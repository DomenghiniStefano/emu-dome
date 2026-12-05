//! The signed-in account of this device, in one of two flows:
//!
//! - **Loopback** ([`Auth::new`], the desktop): the browser, a loopback redirect, PKCE; the
//!   refresh token is kept in a [`SecretStore`] (the system's credential store in the app,
//!   [`MemoryStore`] in tests) and access tokens are refreshed from it when they run out.
//! - **System** ([`Auth::with_system`], Android): the system signs in and hands out access
//!   tokens ([`SystemAuthorizer`]: Google Play Services in the app). No refresh token exists on
//!   this side: the [`SecretStore`] keeps only a marker that a grant was given
//!   ([`GRANT_MARKER`]), never a token.
//!
//! Nothing secret is ever kept in a file, a log or the sync index. Access tokens live in memory
//! for their hour (loopback) or [`SYSTEM_TOKEN_LIFETIME`] (system).

use std::sync::Arc;
use std::time::Duration;

use emudome_core::SignInProblem;
use parking_lot::Mutex;

use crate::loopback::{Loopback, Pages};
use crate::oauth::{self, AccessToken, Endpoints, OAuthClient, Pkce, Secret};
use crate::{time, SyncError};

/// Where the refresh token is kept. Calls may block (the system's credential store): [`Auth`]
/// makes them on a blocking thread.
pub trait SecretStore: Send + Sync {
    fn load(&self) -> Result<Option<Secret>, SyncError>;
    fn save(&self, token: &Secret) -> Result<(), SyncError>;
    fn delete(&self) -> Result<(), SyncError>;
}

/// A store in memory: tests, and a run that must not touch the system's store.
#[derive(Default)]
pub struct MemoryStore {
    value: Mutex<Option<Secret>>,
}

impl SecretStore for MemoryStore {
    fn load(&self) -> Result<Option<Secret>, SyncError> {
        Ok(self.value.lock().clone())
    }

    fn save(&self, token: &Secret) -> Result<(), SyncError> {
        *self.value.lock() = Some(token.clone());
        Ok(())
    }

    fn delete(&self) -> Result<(), SyncError> {
        *self.value.lock() = None;
        Ok(())
    }
}

/// How long the user has to finish the sign-in in the browser.
pub const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(5 * 60);

/// [`Auth::with_system`]: how long an access token from the [`SystemAuthorizer`] is used before
/// another is asked for. Google's tokens last an hour; the system does not say when one was
/// made (it may hand out a cached one), so it is taken for less, and a 401 asks again
/// ([`Auth::invalidate`]).
pub const SYSTEM_TOKEN_LIFETIME: Duration = Duration::from_secs(50 * 60);

/// [`Auth::with_system`]: what the [`SecretStore`] keeps once a grant was given (a flag, never a
/// token).
pub const GRANT_MARKER: &str = "granted";

/// [`Auth::with_system`]: the system that signs in and hands out access tokens for the
/// `drive.file` scope (Google Play Services' authorization on Android). Its calls block:
/// [`Auth`] makes them on a blocking thread.
pub trait SystemAuthorizer: Send + Sync {
    /// An access token. `interactive`: the system may ask the user (the sign-in button);
    /// otherwise only a grant given before counts (none: [`SyncError::AccessExpired`]).
    fn authorize(&self, interactive: bool) -> Result<Secret, SyncError>;
    /// Forgets the cached `token` Drive refused, so the next [`SystemAuthorizer::authorize`]
    /// gets another. Best effort.
    fn clear(&self, token: &Secret);
}

/// How [`Auth`] signs in.
enum Flow {
    /// The browser, the loopback redirect, the refresh token in the store. `None`: a build
    /// without an OAuth client ([`SyncError::NotConfigured`]).
    Loopback(Option<OAuthClient>),
    /// The system hands out access tokens; the store keeps [`GRANT_MARKER`] only.
    System(Arc<dyn SystemAuthorizer>),
}

/// The account name the refresh token is kept under in the system's credential store (service
/// `it.domehub.emudome`, `emudome_platform::cloud::CREDENTIAL_SERVICE`).
pub const REFRESH_TOKEN_ACCOUNT: &str = "google-drive";

/// The account of this device.
pub struct Auth {
    http: reqwest::Client,
    endpoints: Endpoints,
    flow: Flow,
    /// The refresh token (loopback) or [`GRANT_MARKER`] (system).
    store: Arc<dyn SecretStore>,
    /// The current access token; the async lock makes concurrent callers share one refresh.
    access: tokio::sync::Mutex<Option<AccessToken>>,
}

impl Auth {
    /// The loopback flow. `client` is `None` in a build without one
    /// ([`OAuthClient::from_build`]): everything then answers [`SyncError::NotConfigured`].
    pub fn new(
        http: reqwest::Client,
        endpoints: Endpoints,
        client: Option<OAuthClient>,
        store: Arc<dyn SecretStore>,
    ) -> Self {
        Self {
            http,
            endpoints,
            flow: Flow::Loopback(client),
            store,
            access: tokio::sync::Mutex::new(None),
        }
    }

    /// The system flow: `authorizer` hands out the access tokens, `store` keeps only whether a
    /// grant was given. `endpoints` serves the revocation at sign-out.
    pub fn with_system(
        http: reqwest::Client,
        endpoints: Endpoints,
        authorizer: Arc<dyn SystemAuthorizer>,
        store: Arc<dyn SecretStore>,
    ) -> Self {
        Self {
            http,
            endpoints,
            flow: Flow::System(authorizer),
            store,
            access: tokio::sync::Mutex::new(None),
        }
    }

    pub fn http(&self) -> &reqwest::Client {
        &self.http
    }

    /// Whether this build can sign in: the loopback flow needs an OAuth client, the system flow
    /// none.
    pub fn configured(&self) -> bool {
        match &self.flow {
            Flow::Loopback(client) => client.is_some(),
            Flow::System(_) => true,
        }
    }

    /// The loopback flow's client; [`SyncError::NotConfigured`] without one. `None`: the system
    /// flow.
    fn client(&self) -> Result<Option<&OAuthClient>, SyncError> {
        match &self.flow {
            Flow::Loopback(client) => client.as_ref().ok_or(SyncError::NotConfigured).map(Some),
            Flow::System(_) => Ok(None),
        }
    }

    /// Whether a sign-in is kept on this device: a refresh token (loopback) or the grant's
    /// marker (system). The account may still have revoked it: the next request says so with
    /// [`SyncError::AccessExpired`].
    pub async fn signed_in(&self) -> Result<bool, SyncError> {
        self.client()?;
        Ok(self.load_refresh().await?.is_some())
    }

    /// What the store keeps: the refresh token, or the grant's marker.
    async fn load_refresh(&self) -> Result<Option<Secret>, SyncError> {
        let store = self.store.clone();
        tokio::task::spawn_blocking(move || store.load())
            .await
            .map_err(|e| SyncError::Credentials(e.to_string()))?
    }

    async fn save_refresh(&self, token: Secret) -> Result<(), SyncError> {
        let store = self.store.clone();
        tokio::task::spawn_blocking(move || store.save(&token))
            .await
            .map_err(|e| SyncError::Credentials(e.to_string()))?
    }

    /// A usable access token: the one in memory, else a new one (from the refresh token, or
    /// asked of the system without showing anything).
    pub async fn access_token(&self) -> Result<Secret, SyncError> {
        let client = self.client()?;
        let mut access = self.access.lock().await;
        if let Some(token) = access.as_ref().filter(|t| t.fresh_at(time::now_ms())) {
            return Ok(token.token.clone());
        }
        let Some(client) = client else {
            return self.system_access(&mut access).await;
        };
        let refresh = self.load_refresh().await?.ok_or(SyncError::NotSignedIn)?;
        let tokens = oauth::refresh(
            &self.http,
            &self.endpoints,
            client,
            &refresh,
            time::now_ms(),
        )
        .await?;
        if let Some(new_refresh) = tokens.refresh {
            // Google rotates it rarely; the old one stops working once it does.
            self.save_refresh(new_refresh).await?;
        }
        let token = tokens.access.token.clone();
        *access = Some(tokens.access);
        Ok(token)
    }

    /// The system flow's new token: the grant's marker must be there ([`SyncError::NotSignedIn`]
    /// otherwise), then the system is asked without showing anything.
    async fn system_access(&self, access: &mut Option<AccessToken>) -> Result<Secret, SyncError> {
        let authorizer = self.authorizer()?;
        self.load_refresh().await?.ok_or(SyncError::NotSignedIn)?;
        let token = system_authorize(authorizer, false).await?;
        *access = Some(system_token(token.clone()));
        Ok(token)
    }

    /// The system flow's authorizer.
    fn authorizer(&self) -> Result<&Arc<dyn SystemAuthorizer>, SyncError> {
        match &self.flow {
            Flow::System(authorizer) => Ok(authorizer),
            Flow::Loopback(_) => Err(SyncError::NotConfigured),
        }
    }

    /// Forgets the access token in memory because Drive answered 401 to `refused`: the next
    /// [`Auth::access_token`] gets another. The system flow also has the system forget it (it
    /// would hand out the same cached token again), before anyone can ask for a new one.
    ///
    /// Only if `refused` is the token in memory: concurrent requests that carried the same token
    /// all get their 401, and the late ones must not throw away the new token the first one's
    /// invalidation brought (nor have the system clear it).
    pub async fn invalidate(&self, refused: &Secret) {
        let mut access = self.access.lock().await;
        if !access
            .as_ref()
            .is_some_and(|current| current.token.expose() == refused.expose())
        {
            return;
        }
        let Some(old) = access.take() else {
            return;
        };
        if let Flow::System(authorizer) = &self.flow {
            system_clear(authorizer, old.token).await;
        }
    }

    /// The whole sign-in. Loopback: listens on the loopback, has `open` show the authorization
    /// URL (the system browser in the app; printed by `drive_probe --print-url`), waits up to
    /// `timeout` for the redirect, exchanges the code and keeps the refresh token. System: asks
    /// the system, which may show its consent (`open` and `pages` are not used), waits up to
    /// `timeout`, keeps the grant's marker and the token.
    pub async fn sign_in(
        &self,
        open: impl FnOnce(&str) -> Result<(), String>,
        pages: &Pages,
        timeout: Duration,
    ) -> Result<(), SyncError> {
        let Some(client) = self.client()? else {
            return self.sign_in_system(timeout).await;
        };
        let loopback = Loopback::bind().await?;
        let redirect_uri = loopback.redirect_uri().to_owned();
        let pkce = Pkce::new()?;
        let state = oauth::random_token(16)?;
        let url = oauth::authorization_url(&self.endpoints, client, &redirect_uri, &pkce, &state)?;
        open(url.as_str()).map_err(|e| {
            SyncError::SignInFailed(SignInProblem::Browser, format!("browser: {e}"))
        })?;
        let code = tokio::time::timeout(timeout, loopback.wait(&state, pages))
            .await
            .map_err(|_| SyncError::SignInFailed(SignInProblem::TimedOut, "timed out".into()))??;
        let tokens = oauth::exchange_code(
            &self.http,
            &self.endpoints,
            client,
            &code,
            &pkce,
            &redirect_uri,
            time::now_ms(),
        )
        .await?;
        let refresh = tokens
            .refresh
            .ok_or_else(|| SyncError::sign_in("no refresh token in the reply"))?;
        self.save_refresh(refresh).await?;
        *self.access.lock().await = Some(tokens.access);
        Ok(())
    }

    async fn sign_in_system(&self, timeout: Duration) -> Result<(), SyncError> {
        let authorizer = self.authorizer()?;
        let mut access = self.access.lock().await;
        // On a timeout the system's call goes on in its thread; its answer is dropped.
        let token = tokio::time::timeout(timeout, system_authorize(authorizer, true))
            .await
            .map_err(|_| SyncError::SignInFailed(SignInProblem::TimedOut, "timed out".into()))??;
        self.save_refresh(Secret::new(GRANT_MARKER.to_owned()))
            .await?;
        *access = Some(system_token(token));
        Ok(())
    }

    /// Signs this device out: the grant is revoked at Google (best effort: offline, it is
    /// forgotten all the same) and what the store keeps goes. The system flow revokes with the
    /// access token in memory, else one asked of the system without showing anything (revoking
    /// an access token revokes its whole grant), and has the system forget that token.
    pub async fn sign_out(&self) -> Result<(), SyncError> {
        let mut access = self.access.lock().await;
        let in_memory = access.take();
        match &self.flow {
            Flow::Loopback(_) => {
                let Some(refresh) = self.load_refresh().await? else {
                    return Ok(());
                };
                self.revoke(&refresh).await;
            }
            Flow::System(authorizer) => {
                let token = match in_memory {
                    Some(t) => Some(t.token),
                    None => system_authorize(authorizer, false)
                        .await
                        .inspect_err(|e| {
                            log::info!("cloud: sign-out: no token to revoke the grant with ({e})");
                        })
                        .ok(),
                };
                if let Some(token) = token {
                    self.revoke(&token).await;
                    system_clear(authorizer, token).await;
                }
            }
        }
        let store = self.store.clone();
        tokio::task::spawn_blocking(move || store.delete())
            .await
            .map_err(|e| SyncError::Credentials(e.to_string()))?
    }

    /// Revokes `token` at Google, best effort (logged).
    async fn revoke(&self, token: &Secret) {
        if let Err(e) = oauth::revoke(&self.http, &self.endpoints, token).await {
            log::warn!("cloud: sign-out: the grant was not revoked at Google ({e})");
        }
    }
}

/// Asks `authorizer` for a token, on a blocking thread.
async fn system_authorize(
    authorizer: &Arc<dyn SystemAuthorizer>,
    interactive: bool,
) -> Result<Secret, SyncError> {
    let authorizer = authorizer.clone();
    tokio::task::spawn_blocking(move || authorizer.authorize(interactive))
        .await
        .map_err(|e| SyncError::Request(format!("authorize: {e}")))?
}

/// Has `authorizer` forget `token`, on a blocking thread; best effort (logged).
async fn system_clear(authorizer: &Arc<dyn SystemAuthorizer>, token: Secret) {
    let authorizer = authorizer.clone();
    if let Err(e) = tokio::task::spawn_blocking(move || authorizer.clear(&token)).await {
        log::warn!("cloud: a token was not cleared: {e}");
    }
}

/// A token from the system, used for [`SYSTEM_TOKEN_LIFETIME`] from now.
fn system_token(token: Secret) -> AccessToken {
    let lifetime = u64::try_from(SYSTEM_TOKEN_LIFETIME.as_millis()).unwrap_or(u64::MAX);
    AccessToken {
        token,
        expires_at: time::now_ms().saturating_add(lifetime),
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::time::Duration;

    use emudome_core::SignInProblem;
    use serde_json::json;

    use super::{Auth, MemoryStore, SecretStore, SystemAuthorizer, GRANT_MARKER};
    use crate::loopback::Pages;
    use crate::oauth::{Endpoints, OAuthClient, Secret, DRIVE_FILE_SCOPE};
    use crate::test_http::{MockServer, Reply};
    use crate::SyncError;

    fn endpoints(server: &MockServer) -> Endpoints {
        Endpoints {
            authorize: server.url("/authorize"),
            token: server.url("/token"),
            revoke: server.url("/revoke"),
        }
    }

    fn auth(server: &MockServer, store: Arc<MemoryStore>, secret: Option<&str>) -> Auth {
        Auth::new(
            crate::http::client().unwrap(),
            endpoints(server),
            Some(OAuthClient::new("client-1", secret)),
            store,
        )
    }

    #[tokio::test]
    async fn the_whole_sign_in_through_the_loopback_keeps_the_refresh_token() {
        let server = MockServer::start(|r| match r.path() {
            "/token" => Reply::json(
                200,
                json!({ "access_token": "at-1", "expires_in": 3599,
                        "refresh_token": "rt-1", "scope": DRIVE_FILE_SCOPE,
                        "token_type": "Bearer" }),
            ),
            _ => Reply::bytes(404, b""),
        })
        .await;
        let store = Arc::new(MemoryStore::default());
        let auth = auth(&server, store.clone(), Some("shh"));
        // The "browser": reads the URL, follows the redirect like Google would.
        let browser = |url: &str| {
            let url = url::Url::parse(url).unwrap();
            let q: Vec<(String, String)> = url.query_pairs().into_owned().collect();
            let get = |n: &str| q.iter().find(|(k, _)| k == n).unwrap().1.clone();
            assert_eq!(get("client_id"), "client-1");
            assert_eq!(get("code_challenge_method"), "S256");
            assert_eq!(get("scope"), DRIVE_FILE_SCOPE);
            let redirect = get("redirect_uri");
            let state = get("state");
            tokio::spawn(async move {
                let target = format!("{redirect}?state={state}&code=code-1");
                let addr = redirect
                    .trim_start_matches("http://")
                    .trim_end_matches('/')
                    .to_owned();
                use tokio::io::{AsyncReadExt, AsyncWriteExt};
                let mut s = tokio::net::TcpStream::connect(addr).await.unwrap();
                let path = target.split_once("/?").unwrap().1;
                s.write_all(format!("GET /?{path} HTTP/1.1\r\n\r\n").as_bytes())
                    .await
                    .unwrap();
                let mut out = Vec::new();
                s.read_to_end(&mut out).await.unwrap();
            });
            Ok(())
        };
        auth.sign_in(browser, &Pages::plain(), Duration::from_secs(10))
            .await
            .unwrap();
        assert_eq!(store.load().unwrap().unwrap().expose(), "rt-1");
        assert_eq!(auth.access_token().await.unwrap().expose(), "at-1");
        let reqs = server.requests();
        assert_eq!(reqs.len(), 1, "the cached access token is reused");
        let exchange = &reqs[0];
        assert_eq!(exchange.method, "POST");
        assert_eq!(
            exchange.form_value("grant_type").as_deref(),
            Some("authorization_code")
        );
        assert_eq!(exchange.form_value("code").as_deref(), Some("code-1"));
        assert_eq!(exchange.form_value("client_secret").as_deref(), Some("shh"));
        let verifier = exchange.form_value("code_verifier").unwrap();
        assert_eq!(verifier.len(), 64);
        assert!(exchange
            .form_value("redirect_uri")
            .unwrap()
            .starts_with("http://127.0.0.1:"));
    }

    #[tokio::test]
    async fn a_timed_out_sign_in_keeps_nothing() {
        let server = MockServer::start(|_| Reply::bytes(500, b"")).await;
        let store = Arc::new(MemoryStore::default());
        let auth = auth(&server, store.clone(), None);
        let e = auth
            .sign_in(|_| Ok(()), &Pages::plain(), Duration::from_millis(50))
            .await
            .unwrap_err();
        assert_eq!(
            e,
            SyncError::SignInFailed(SignInProblem::TimedOut, "timed out".into())
        );
        assert!(store.load().unwrap().is_none());
        assert!(server.requests().is_empty());
    }

    #[tokio::test]
    async fn the_access_token_is_refreshed_and_a_revoked_grant_says_sign_in_again() {
        let server = MockServer::start(|r| {
            match r.form_value("refresh_token").as_deref() {
                Some("good") => Reply::json(
                    200,
                    json!({ "access_token": "fresh", "expires_in": 3600, "scope": DRIVE_FILE_SCOPE }),
                ),
                _ => Reply::json(
                    400,
                    json!({ "error": "invalid_grant", "error_description": "Token has been expired or revoked." }),
                ),
            }
        })
        .await;
        let store = Arc::new(MemoryStore::default());
        let auth = auth(&server, store.clone(), None);
        assert_eq!(
            auth.access_token().await.unwrap_err(),
            SyncError::NotSignedIn
        );
        store.save(&Secret::new("good".into())).unwrap();
        assert!(auth.signed_in().await.unwrap());
        assert_eq!(auth.access_token().await.unwrap().expose(), "fresh");
        let refresh = &server.requests()[0];
        assert_eq!(
            refresh.form_value("grant_type").as_deref(),
            Some("refresh_token")
        );
        assert_eq!(refresh.form_value("client_id").as_deref(), Some("client-1"));
        assert_eq!(
            refresh.form_value("client_secret"),
            None,
            "no secret in this build"
        );
        auth.invalidate(&Secret::new("fresh".into())).await;
        store.save(&Secret::new("revoked".into())).unwrap();
        assert_eq!(
            auth.access_token().await.unwrap_err(),
            SyncError::AccessExpired
        );
    }

    #[tokio::test]
    async fn sign_out_revokes_and_forgets_even_offline() {
        // Google's revocation answers `{}`.
        let server = MockServer::start(|_| Reply::bytes(200, b"{}")).await;
        let store = Arc::new(MemoryStore::default());
        store.save(&Secret::new("rt".into())).unwrap();
        let auth = auth(&server, store.clone(), None);
        auth.sign_out().await.unwrap();
        assert!(store.load().unwrap().is_none());
        let revoke = &server.requests()[0];
        assert_eq!(revoke.path(), "/revoke");
        assert_eq!(revoke.form_value("token").as_deref(), Some("rt"));

        // Offline: the revocation fails, the token goes all the same.
        store.save(&Secret::new("rt".into())).unwrap();
        // A port that was free a moment ago: nothing answers there.
        let port = std::net::TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let offline = Auth::new(
            crate::http::client().unwrap(),
            Endpoints {
                authorize: format!("http://127.0.0.1:{port}/a"),
                token: format!("http://127.0.0.1:{port}/t"),
                revoke: format!("http://127.0.0.1:{port}/r"),
            },
            Some(OAuthClient::new("c", None)),
            store.clone(),
        );
        offline.sign_out().await.unwrap();
        assert!(store.load().unwrap().is_none());
    }

    /// A system that hands out `token-<n>` (n counting the tokens given), or the error set.
    #[derive(Default)]
    struct FakeSystem {
        calls: parking_lot::Mutex<Vec<String>>,
        refuse: parking_lot::Mutex<Option<SyncError>>,
        given: std::sync::atomic::AtomicUsize,
    }

    impl FakeSystem {
        fn calls(&self) -> Vec<String> {
            self.calls.lock().clone()
        }
    }

    impl SystemAuthorizer for FakeSystem {
        fn authorize(&self, interactive: bool) -> Result<Secret, SyncError> {
            self.calls.lock().push(format!("authorize({interactive})"));
            if let Some(e) = self.refuse.lock().clone() {
                return Err(e);
            }
            let n = self.given.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
            Ok(Secret::new(format!("token-{n}")))
        }

        fn clear(&self, token: &Secret) {
            self.calls.lock().push(format!("clear({})", token.expose()));
        }
    }

    fn system_auth(server: &MockServer, system: Arc<FakeSystem>, store: Arc<MemoryStore>) -> Auth {
        Auth::with_system(
            crate::http::client().unwrap(),
            endpoints(server),
            system,
            store,
        )
    }

    #[tokio::test]
    async fn the_system_sign_in_keeps_a_marker_and_never_a_token() {
        let server = MockServer::start(|_| Reply::bytes(500, b"")).await;
        let (system, store) = (
            Arc::new(FakeSystem::default()),
            Arc::new(MemoryStore::default()),
        );
        let auth = system_auth(&server, system.clone(), store.clone());
        assert!(auth.configured());
        assert!(!auth.signed_in().await.unwrap());
        assert_eq!(
            auth.access_token().await.unwrap_err(),
            SyncError::NotSignedIn
        );
        assert!(system.calls().is_empty(), "not signed in: nothing asked");

        auth.sign_in(
            |_| panic!("no browser in the system flow"),
            &Pages::plain(),
            Duration::from_secs(10),
        )
        .await
        .unwrap();
        assert_eq!(store.load().unwrap().unwrap().expose(), GRANT_MARKER);
        assert!(auth.signed_in().await.unwrap());
        assert_eq!(auth.access_token().await.unwrap().expose(), "token-1");
        assert_eq!(system.calls(), ["authorize(true)"], "the token is reused");
        assert!(server.requests().is_empty());
    }

    #[tokio::test]
    async fn a_refused_token_is_cleared_and_the_next_one_is_asked_without_showing_anything() {
        let server = MockServer::start(|_| Reply::bytes(500, b"")).await;
        let (system, store) = (
            Arc::new(FakeSystem::default()),
            Arc::new(MemoryStore::default()),
        );
        store.save(&Secret::new(GRANT_MARKER.into())).unwrap();
        let auth = system_auth(&server, system.clone(), store.clone());
        assert_eq!(auth.access_token().await.unwrap().expose(), "token-1");
        auth.invalidate(&Secret::new("token-1".into())).await;
        assert_eq!(auth.access_token().await.unwrap().expose(), "token-2");
        assert_eq!(
            system.calls(),
            ["authorize(false)", "clear(token-1)", "authorize(false)"]
        );
        // The second time nothing is in memory: nothing to clear.
        let token_2 = Secret::new("token-2".into());
        auth.invalidate(&token_2).await;
        auth.invalidate(&token_2).await;
        assert_eq!(&system.calls()[3..], ["clear(token-2)"]);

        // The grant was taken back: sign in again.
        *system.refuse.lock() = Some(SyncError::AccessExpired);
        assert_eq!(
            auth.access_token().await.unwrap_err(),
            SyncError::AccessExpired
        );
    }

    #[tokio::test]
    async fn a_late_refusal_of_an_older_token_keeps_the_newer_one() {
        let server = MockServer::start(|_| Reply::bytes(500, b"")).await;
        let (system, store) = (
            Arc::new(FakeSystem::default()),
            Arc::new(MemoryStore::default()),
        );
        store.save(&Secret::new(GRANT_MARKER.into())).unwrap();
        let auth = system_auth(&server, system.clone(), store.clone());
        // Two requests carry token-1; both are refused.
        let token_1 = auth.access_token().await.unwrap();
        assert_eq!(token_1.expose(), "token-1");
        auth.invalidate(&token_1).await;
        assert_eq!(auth.access_token().await.unwrap().expose(), "token-2");
        // The second request's refusal comes late: token-2 stays, and the system keeps it.
        auth.invalidate(&token_1).await;
        assert_eq!(auth.access_token().await.unwrap().expose(), "token-2");
        assert_eq!(
            system.calls(),
            ["authorize(false)", "clear(token-1)", "authorize(false)"],
            "nothing cleared for the late refusal, no new token asked"
        );
    }

    #[tokio::test]
    async fn a_late_refusal_keeps_the_newer_token_in_the_loopback_flow_too() {
        let server = MockServer::start(|r| match r.form_value("refresh_token").as_deref() {
            Some("good") => Reply::json(
                200,
                json!({ "access_token": "fresh", "expires_in": 3600, "scope": DRIVE_FILE_SCOPE }),
            ),
            _ => Reply::bytes(400, b""),
        })
        .await;
        let store = Arc::new(MemoryStore::default());
        store.save(&Secret::new("good".into())).unwrap();
        let auth = auth(&server, store, None);
        assert_eq!(auth.access_token().await.unwrap().expose(), "fresh");
        // A refusal of some other, older token changes nothing: no second refresh.
        auth.invalidate(&Secret::new("older".into())).await;
        assert_eq!(auth.access_token().await.unwrap().expose(), "fresh");
        assert_eq!(server.requests().len(), 1);
    }

    #[tokio::test]
    async fn a_system_sign_in_refused_or_timed_out_keeps_nothing() {
        let server = MockServer::start(|_| Reply::bytes(500, b"")).await;
        let (system, store) = (
            Arc::new(FakeSystem::default()),
            Arc::new(MemoryStore::default()),
        );
        let auth = system_auth(&server, system.clone(), store.clone());
        let refused = SyncError::SignInFailed(SignInProblem::NotGranted, "cancelled".into());
        *system.refuse.lock() = Some(refused.clone());
        let e = auth
            .sign_in(|_| Ok(()), &Pages::plain(), Duration::from_secs(10))
            .await
            .unwrap_err();
        assert_eq!(e, refused);
        assert!(store.load().unwrap().is_none());

        /// A system that never answers in time.
        struct Slow;
        impl SystemAuthorizer for Slow {
            fn authorize(&self, _: bool) -> Result<Secret, SyncError> {
                std::thread::sleep(Duration::from_millis(500));
                Ok(Secret::new("late".into()))
            }
            fn clear(&self, _: &Secret) {}
        }
        let slow = Auth::with_system(
            crate::http::client().unwrap(),
            endpoints(&server),
            Arc::new(Slow),
            store.clone(),
        );
        let e = slow
            .sign_in(|_| Ok(()), &Pages::plain(), Duration::from_millis(50))
            .await
            .unwrap_err();
        assert_eq!(
            e,
            SyncError::SignInFailed(SignInProblem::TimedOut, "timed out".into())
        );
        assert!(store.load().unwrap().is_none());
    }

    #[tokio::test]
    async fn the_system_sign_out_revokes_with_a_token_clears_it_and_forgets_the_grant() {
        let server = MockServer::start(|_| Reply::bytes(200, b"{}")).await;
        let (system, store) = (
            Arc::new(FakeSystem::default()),
            Arc::new(MemoryStore::default()),
        );
        let auth = system_auth(&server, system.clone(), store.clone());
        auth.sign_in(|_| Ok(()), &Pages::plain(), Duration::from_secs(10))
            .await
            .unwrap();
        auth.sign_out().await.unwrap();
        assert!(store.load().unwrap().is_none());
        assert!(!auth.signed_in().await.unwrap());
        let revoke = &server.requests()[0];
        assert_eq!(revoke.path(), "/revoke");
        assert_eq!(revoke.form_value("token").as_deref(), Some("token-1"));
        assert_eq!(system.calls(), ["authorize(true)", "clear(token-1)"]);

        // No token in memory (a new run): one is asked without showing anything.
        store.save(&Secret::new(GRANT_MARKER.into())).unwrap();
        let next_run = system_auth(&server, system.clone(), store.clone());
        next_run.sign_out().await.unwrap();
        assert_eq!(
            server.requests()[1].form_value("token").as_deref(),
            Some("token-2")
        );
        assert_eq!(&system.calls()[2..], ["authorize(false)", "clear(token-2)"]);
        assert!(store.load().unwrap().is_none());

        // No grant any more at the system, and offline: the marker goes all the same.
        store.save(&Secret::new(GRANT_MARKER.into())).unwrap();
        *system.refuse.lock() = Some(SyncError::AccessExpired);
        let port = std::net::TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let offline = Auth::with_system(
            crate::http::client().unwrap(),
            Endpoints {
                authorize: format!("http://127.0.0.1:{port}/a"),
                token: format!("http://127.0.0.1:{port}/t"),
                revoke: format!("http://127.0.0.1:{port}/r"),
            },
            system.clone(),
            store.clone(),
        );
        offline.sign_out().await.unwrap();
        assert!(store.load().unwrap().is_none());
        assert_eq!(server.requests().len(), 2);
    }

    #[tokio::test]
    async fn a_build_without_a_client_is_not_configured() {
        let auth = Auth::new(
            crate::http::client().unwrap(),
            Endpoints::google(),
            None,
            Arc::new(MemoryStore::default()),
        );
        assert!(!auth.configured());
        assert_eq!(
            auth.signed_in().await.unwrap_err(),
            SyncError::NotConfigured
        );
        assert_eq!(
            auth.access_token().await.unwrap_err(),
            SyncError::NotConfigured
        );
    }
}
