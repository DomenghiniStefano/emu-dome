//! The HTTP clients of the sync: reqwest on tokio, TLS by rustls with the ring provider and the
//! system's root certificates (`rustls-native-certs`: Windows' certificate store, the Linux
//! certificate files). HTTP/1.1 only: reqwest is built without its `http2` feature and the
//! rustls configuration offers no ALPN, so no HTTP/2 keep-alive is needed. Two of them:
//!
//! - [`client`] for every request: it keeps a connection for the next request only
//!   [`POOL_IDLE_TIMEOUT`], so a connection a phone's Wi-Fi or a router dropped silently while
//!   idle is not reused (a request written on such a connection gets no answer and no error);
//!   TCP keep-alive probes find a dead one sooner.
//! - [`upload_client`] for the chunks of a resumable upload, for the multipart upload of a
//!   small file and for every retry of a request that got no answer
//!   (`drive::rest::RestDrive`): no read timeout, and it never reuses a connection, so a retry
//!   always goes on a new one.
//!
//! How long a request may wait is the caller's: the Drive client gives each small request its
//! own limit ([`ANSWER_TIMEOUT`], `drive::rest`), the token endpoint too (`oauth.rs`).
//!
//! Android: `rustls-native-certs` finds no roots there, so the app builds its client with
//! [`client_with_roots`] and Android's own trust store (`AndroidCAStore`, the system's
//! certificates, read on the Kotlin side through `emudome_platform::cloud::root_certificates`).

use std::sync::Arc;
use std::time::Duration;

use rustls::pki_types::CertificateDer;
use rustls::RootCertStore;

use crate::SyncError;

/// The `User-Agent` of every request: the app and its version, nothing about the user.
pub const USER_AGENT: &str = concat!("EmuDome/", env!("CARGO_PKG_VERSION"));

/// How long a connection may take to open (TCP and TLS).
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
/// How long a small request (a listing, a file's metadata, a property change, the token
/// endpoint) may take from its start to the end of its answer before it is tried again on a new
/// connection. Drive answers these in well under a second; past this the connection is taken
/// for dead.
pub const ANSWER_TIMEOUT: Duration = Duration::from_secs(15);
/// The outer bound of [`client`]: how long a request may go without receiving anything,
/// counted from its start until the answer's head, then reset at each piece of the body (a
/// download). Every Drive request gives itself a shorter limit for its answer's head. Not on
/// the upload client: reqwest counts it from the start of the request while its body is still
/// going up, so a chunk taking longer than this to send would fail every time on a slow line.
pub const READ_TIMEOUT: Duration = Duration::from_secs(60);
/// How long [`client`] keeps an idle connection for the next request: the requests of one sync
/// follow each other closely and share it; a connection idle longer is closed, never reused.
pub const POOL_IDLE_TIMEOUT: Duration = Duration::from_secs(15);
/// TCP keep-alive on every connection: the first probe after this much idle time, then every
/// [`KEEPALIVE_INTERVAL`], [`KEEPALIVE_RETRIES`] times.
pub const KEEPALIVE: Duration = Duration::from_secs(15);
pub const KEEPALIVE_INTERVAL: Duration = Duration::from_secs(5);
pub const KEEPALIVE_RETRIES: u32 = 3;

/// The client, with the system's root certificates. Reads the certificate store: build it once
/// and clone it (a clone shares the connections).
pub fn client() -> Result<reqwest::Client, SyncError> {
    client_with_roots(native_roots())
}

/// The client trusting `roots` only.
pub fn client_with_roots(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
) -> Result<reqwest::Client, SyncError> {
    build(roots, Shape::Pooled)
}

/// The client of resumable upload chunks, of multipart uploads and of the retries after a
/// request got no answer, with the system's root certificates: no read timeout (see
/// [`READ_TIMEOUT`]); the upload itself ends a chunk or a multipart body that stops moving
/// (`drive::rest::RestDrive::stall`, `answer`), and a retry carries its own limit. Never reuses
/// a connection.
pub fn upload_client() -> Result<reqwest::Client, SyncError> {
    upload_client_with_roots(native_roots())
}

/// The upload client ([`upload_client`]) trusting `roots` only.
pub fn upload_client_with_roots(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
) -> Result<reqwest::Client, SyncError> {
    build(roots, Shape::Fresh)
}

fn native_roots() -> Vec<CertificateDer<'static>> {
    let found = rustls_native_certs::load_native_certs();
    for e in &found.errors {
        log::warn!("cloud: a system certificate could not be read: {e}");
    }
    found.certs
}

/// Which of the two clients.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Shape {
    /// [`client`]: a read timeout, idle connections kept [`POOL_IDLE_TIMEOUT`].
    Pooled,
    /// [`upload_client`]: no read timeout, no connection kept.
    Fresh,
}

/// What a client is built with: the values the tests hold.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Settings {
    connect: Duration,
    read: Option<Duration>,
    /// Idle connections kept per host (`None`: no limit).
    idle_per_host: Option<usize>,
    idle_timeout: Duration,
    keepalive: Duration,
    keepalive_interval: Duration,
    keepalive_retries: u32,
}

impl Shape {
    fn settings(self) -> Settings {
        let pooled = Settings {
            connect: CONNECT_TIMEOUT,
            read: Some(READ_TIMEOUT),
            idle_per_host: None,
            idle_timeout: POOL_IDLE_TIMEOUT,
            keepalive: KEEPALIVE,
            keepalive_interval: KEEPALIVE_INTERVAL,
            keepalive_retries: KEEPALIVE_RETRIES,
        };
        match self {
            Shape::Pooled => pooled,
            Shape::Fresh => Settings {
                read: None,
                idle_per_host: Some(0),
                ..pooled
            },
        }
    }
}

fn build(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
    shape: Shape,
) -> Result<reqwest::Client, SyncError> {
    let mut store = RootCertStore::empty();
    let (added, ignored) = store.add_parsable_certificates(roots);
    if ignored > 0 {
        log::debug!("cloud: {ignored} system certificates not usable by rustls");
    }
    if added == 0 {
        log::warn!("cloud: no root certificate found: HTTPS requests will fail");
    }
    let tls = rustls::ClientConfig::builder_with_provider(Arc::new(
        rustls::crypto::ring::default_provider(),
    ))
    .with_safe_default_protocol_versions()
    .map_err(|e| SyncError::Request(format!("TLS set-up: {e}")))?
    .with_root_certificates(store)
    .with_no_client_auth();
    let s = shape.settings();
    let mut builder = reqwest::Client::builder()
        .use_preconfigured_tls(tls)
        .user_agent(USER_AGENT)
        .connect_timeout(s.connect)
        .pool_idle_timeout(s.idle_timeout)
        .tcp_keepalive(s.keepalive)
        .tcp_keepalive_interval(s.keepalive_interval)
        .tcp_keepalive_retries(s.keepalive_retries);
    if let Some(read) = s.read {
        builder = builder.read_timeout(read);
    }
    if let Some(idle) = s.idle_per_host {
        builder = builder.pool_max_idle_per_host(idle);
    }
    builder
        .build()
        .map_err(|e| SyncError::Request(e.without_url().to_string()))
}

/// Why a request got no answer, for the log: the connection did not open, did not open in
/// time, the answer did not come in time, or the connection broke.
pub fn transport_cause(e: &reqwest::Error) -> &'static str {
    match (e.is_connect(), e.is_timeout()) {
        (true, true) => "connect timed out",
        (true, false) => "connect failed",
        (false, true) => "no answer in time",
        (false, false) => "connection failed",
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::{Settings, Shape};

    #[test]
    fn the_client_builds_with_the_system_roots() {
        super::client().unwrap();
        super::client_with_roots(Vec::new()).unwrap();
        super::upload_client().unwrap();
        super::upload_client_with_roots(Vec::new()).unwrap();
    }

    #[test]
    fn connections_open_fast_and_are_not_kept_idle_for_long() {
        let secs = Duration::from_secs;
        assert_eq!(
            Shape::Pooled.settings(),
            Settings {
                connect: secs(10),
                read: Some(secs(60)),
                idle_per_host: None,
                idle_timeout: secs(15),
                keepalive: secs(15),
                keepalive_interval: secs(5),
                keepalive_retries: 3,
            }
        );
        // The chunks' and the retries' client: no read timeout, never a reused connection.
        assert_eq!(
            Shape::Fresh.settings(),
            Settings {
                read: None,
                idle_per_host: Some(0),
                ..Shape::Pooled.settings()
            }
        );
        // A small request gives up well before the client's outer bound would.
        assert!(super::ANSWER_TIMEOUT * 3 <= super::READ_TIMEOUT);
    }
}
