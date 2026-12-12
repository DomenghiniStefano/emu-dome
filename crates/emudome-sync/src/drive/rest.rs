//! [`DriveApi`] over Drive REST v3 (reqwest).
//!
//! - Small files (up to [`MULTIPART_MAX`]) go up in one multipart request (metadata + content),
//!   its body streamed in pieces of [`BODY_PIECE`] bytes on the upload client (a new connection
//!   every attempt, no read timeout) and judged by how it moves, never by a total time: the
//!   attempt is lost when the connection takes no piece for [`RestDrive::answer`], or when
//!   Drive's answer has not come that long after the last piece was taken (plus the time the
//!   body's last [`READ_AHEAD`] bytes took to be taken: what the buffers ahead of the line may
//!   still hold). A slow line that keeps taking pieces goes on for as long as it takes.
//! - Bigger ones use the resumable protocol: a session is opened (`uploadType=resumable`), the
//!   content goes up in chunks of [`RestDrive::chunk`] bytes (a multiple of 256 KiB, as Drive
//!   requires), and after an interruption (a dropped connection, a 5xx, a chunk that stopped
//!   moving for [`RestDrive::stall`]) the client asks the session how much it holds
//!   (`Content-Range: bytes */<size>`) and goes on from there; a session Drive no longer knows
//!   (404 / 410) is started again from the first byte. The session also survives a restart when
//!   the content carries a [`Resume`] (#332): its URL, size, MD5 and metadata are handed to the
//!   app's [`super::UploadKeeper`] before the first chunk and taken back when the upload ends
//!   (done, session gone, stopped); the next upload of the same target, if the content is the
//!   same (size and MD5) and the metadata too, asks the session where it stands and goes on from
//!   there ([`RestDrive::resume_session`]), else begins again. A chunk's body is streamed in pieces of
//!   [`PIECE`] bytes, read as the connection takes them: a game file's progress and its X, and a
//!   big save's push progress ([`super::Sent`]), move with each piece, not once a chunk, and no
//!   chunk is held in memory. Each chunk is logged at info level with its timings (first piece
//!   taken, body handed over, Drive's answer). Chunks go through the
//!   upload client (`http::upload_client`), which has no read timeout: reqwest's would end a
//!   chunk still going up on a slow line.
//! - Every request carries the access token of the [`TokenSource`]; a 401 makes it get a new one
//!   and the request is sent once more. 429, 5xx and Drive's rate-limit 403s are retried with a
//!   growing pause.
//! - Every attempt has a time limit of its own ([`RestDrive::answer`], `http::ANSWER_TIMEOUT`):
//!   a small request (a listing, a file's metadata, a property change, the trash, opening an
//!   upload session) must have its whole answer within it; a multipart upload is judged by its
//!   body's progress, as above; a download must have its answer's head within it, then
//!   its body may not stop for [`RestDrive::stall`]. A request that got no answer in time, or
//!   whose connection failed, is tried again on a new connection (`http::upload_client`, which
//!   keeps none): at once after a timeout (the wait is behind it), after the growing pause
//!   otherwise. Each retry is logged at info level with its cause. The attempts count is the
//!   same for every cause ([`ATTEMPTS`]).
//! - A request that makes something (a folder, a new small file) may have been carried out
//!   although its answer never came: before it is sent again (after no answer on an open
//!   connection, or a 5xx), the client looks for what it would have made (the folder by parent,
//!   name and `appProperties`, the file by parent, name and MD5) and takes the oldest found
//!   instead of making a second copy. A resumable upload needs no such look: its session makes
//!   the file only once. A `copy` is not looked for: it only makes the conflict copies, where a
//!   second identical copy changes nothing.
//!
//! The session URL of a resumable upload is a credential of its own: it is never logged.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::{BoxFuture, FutureExt};
use parking_lot::Mutex;
use serde::Deserialize;
use serde_json::{json, Value as Json};
use tokio::io::AsyncWriteExt;

use super::{
    hex, upload_target, Account, Change, ChangesPage, Content, Downloaded, DriveApi, PendingUpload,
    Properties, Quota, RemoteFile, Resume, TokenSource, FOLDER_MIME,
};
use crate::oauth::Secret;
use crate::SyncError;

/// Largest content sent in one multipart request.
pub const MULTIPART_MAX: u64 = 5 * 1024 * 1024;
/// Drive wants resumable chunks in multiples of this.
pub const CHUNK_UNIT: u64 = 256 * 1024;
/// Bytes of a chunk's body read and handed to the connection at a time.
pub const PIECE: u64 = 1024 * 1024;
/// Bytes of a multipart body handed to the connection at a time. Small on purpose: the HTTP
/// stack takes pieces ahead of the line, at most 16 of them in its write queue, so the pieces
/// the connection has taken are a fair sign of how much the line has carried (a 1 MiB piece, as
/// the resumable chunks use, would show nothing on a line of a few tens of KiB per second).
pub const BODY_PIECE: usize = 4 * 1024;
/// How much of a multipart body is assumed to sit in the buffers ahead of the line when the last
/// piece is taken ([`Moving`]).
const READ_AHEAD: u64 = 256 * 1024;
/// How many times one request is tried in all (transient errors, a lost chunk).
const ATTEMPTS: u32 = 5;
/// The fields of a file every call asks for.
const FILE_FIELDS: &str = "id,name,parents,mimeType,md5Checksum,size,modifiedTime,appProperties";

/// Drive REST v3 with the token of `T`.
pub struct RestDrive<T> {
    http: reqwest::Client,
    /// Resumable chunks, and the retries of a request that got no answer: no read timeout, never
    /// a reused connection (`http::upload_client`).
    upload_http: reqwest::Client,
    tokens: T,
    api: String,
    upload: String,
    /// Bytes per resumable chunk (a multiple of [`CHUNK_UNIT`]). Each one ends with Drive's
    /// answer, a round trip: large, since a lost chunk resumes from what Drive holds anyway.
    pub chunk: u64,
    /// A chunk that hands no piece to the connection for this long, or whose answer has not
    /// come this long after its last piece, is lost (and resumed). A download whose body brings
    /// nothing for this long fails.
    pub stall: Duration,
    /// How long one attempt of a small request may take, its answer included; a download's
    /// answer head must come within it (`http::ANSWER_TIMEOUT`).
    pub answer: Duration,
    /// Largest content sent in one multipart request ([`MULTIPART_MAX`]).
    pub multipart_max: u64,
    /// Pause before the first retry; doubled at each one.
    pub retry_pause: Duration,
}

/// How long one attempt of a request may wait.
#[derive(Clone, Copy)]
enum Limit<'a> {
    /// The whole answer, body included (a small request).
    Whole(Duration),
    /// The answer's head; the body (a download) is read under [`RestDrive::stall`].
    Head(Duration),
    /// A request with a body going up (a multipart upload): judged by how the body moves, not
    /// by a total time ([`Moving`]).
    Moving(&'a Moving),
}

/// The progress of a multipart body going up, shared by the stream that hands its pieces to the
/// connection and the attempt that watches it. The attempt is lost when no piece is taken for
/// `window`, or when the answer has not come `answer` after the last piece was taken (see
/// [`Moving::deadline`]). A slow line that keeps taking pieces is never lost, however long the
/// body takes.
///
/// What this measures: the pieces the connection has taken, not the bytes on the wire. The HTTP
/// stack and the socket buffer what they take (a few dozen KiB in the stack's write queue, the
/// system's send buffer behind it), so a piece is taken up to that much ahead of the line. A
/// line that stops is still seen, one window after the buffers are full; the buffered tail
/// that is still on its way when the last piece is taken is allowed for in the wait for the
/// answer.
struct Moving {
    window: Duration,
    answer: Duration,
    /// Bytes of the body the whole upload has.
    total: u64,
    state: Mutex<MovingState>,
}

#[derive(Clone, Copy)]
struct MovingState {
    /// Bytes handed to the connection in this attempt.
    handed: u64,
    /// When the attempt started or the last piece was taken.
    last: tokio::time::Instant,
    /// When the connection asked for a piece past the end: the whole body is handed over.
    drained: Option<tokio::time::Instant>,
    /// When the body's last [`READ_AHEAD`] bytes began to be taken.
    tail_from: Option<tokio::time::Instant>,
}

/// Why a [`Moving`] attempt was given up.
enum Overdue {
    /// No piece taken for the window.
    Stopped,
    /// The body is handed over and Drive did not answer.
    Silent,
}

impl Moving {
    fn new(window: Duration, answer: Duration, total: u64) -> Self {
        Self {
            window,
            answer,
            total,
            state: Mutex::new(MovingState {
                handed: 0,
                last: tokio::time::Instant::now(),
                drained: None,
                tail_from: None,
            }),
        }
    }

    /// A new attempt starts: nothing handed over yet.
    fn restart(&self) {
        *self.state.lock() = MovingState {
            handed: 0,
            last: tokio::time::Instant::now(),
            drained: None,
            tail_from: None,
        };
    }

    /// The connection took a piece of `n` bytes.
    fn handed(&self, n: u64) {
        let mut s = self.state.lock();
        s.handed += n;
        s.last = tokio::time::Instant::now();
        if s.tail_from.is_none() && s.handed + READ_AHEAD >= self.total {
            s.tail_from = Some(s.last);
        }
    }

    /// The connection asked for a piece past the end.
    fn drained(&self) {
        self.state
            .lock()
            .drained
            .get_or_insert(tokio::time::Instant::now());
    }

    /// When the attempt is lost if nothing moves before. While pieces are still to be taken:
    /// `window` after the last one. Once the last is taken: `answer` after it, plus the time the
    /// body's last [`READ_AHEAD`] bytes took to be taken, which is what the buffers ahead of the
    /// line still need to carry them when the line is slow (a fast line makes that nothing).
    fn deadline(&self) -> tokio::time::Instant {
        let s = *self.state.lock();
        self.deadline_of(&s)
    }

    fn deadline_of(&self, s: &MovingState) -> tokio::time::Instant {
        match s.drained {
            Some(at) => at + self.answer + at.saturating_duration_since(s.tail_from.unwrap_or(at)),
            None => s.last + self.window,
        }
    }

    fn overdue(&self) -> Option<Overdue> {
        let s = *self.state.lock();
        let late = tokio::time::Instant::now() >= self.deadline_of(&s);
        match (late, s.drained) {
            (true, Some(_)) => Some(Overdue::Silent),
            (true, None) => Some(Overdue::Stopped),
            (false, _) => None,
        }
    }

    /// The body's pieces, [`BODY_PIECE`] bytes each, as the connection asks for them.
    fn pieces(
        self: &Arc<Self>,
        body: Arc<Vec<u8>>,
    ) -> impl futures_util::Stream<Item = Result<Vec<u8>, std::io::Error>> + Send + Sync + 'static
    {
        let moving = self.clone();
        futures_util::stream::try_unfold((body, 0usize), move |(body, at)| {
            let moving = moving.clone();
            async move {
                if at >= body.len() {
                    moving.drained();
                    return Ok::<_, std::io::Error>(None);
                }
                let end = (at + BODY_PIECE).min(body.len());
                moving.handed((end - at) as u64);
                Ok(Some((body[at..end].to_vec(), (body, end))))
            }
        })
    }
}

/// How one attempt ended.
enum Attempt {
    Answer(reqwest::Response),
    /// No answer: the connection failed or the time ran out; `cause` for the log. `connect`:
    /// the connection never opened, so nothing reached Drive.
    NoAnswer {
        cause: &'static str,
        timed_out: bool,
        connect: bool,
        error: SyncError,
    },
}

/// What a request that makes something got: Drive's answer, or the file or folder an earlier
/// attempt with no answer made after all ([`RestDrive::send_checked`]).
enum Got {
    Answer(reqwest::Response),
    Found(RemoteFile),
}

/// Looks for what a request that makes something would have made.
type Look<'a> = dyn Fn() -> BoxFuture<'a, Result<Option<RemoteFile>, SyncError>> + Send + Sync + 'a;

impl<T: TokenSource> RestDrive<T> {
    /// Google's Drive. `upload_http`: the client of the chunks (`http::upload_client`).
    pub fn new(http: reqwest::Client, upload_http: reqwest::Client, tokens: T) -> Self {
        Self::with_base(
            http,
            upload_http,
            tokens,
            "https://www.googleapis.com/drive/v3",
            "https://www.googleapis.com/upload/drive/v3",
        )
    }

    /// Another base URL (tests: a local server).
    pub fn with_base(
        http: reqwest::Client,
        upload_http: reqwest::Client,
        tokens: T,
        api: &str,
        upload: &str,
    ) -> Self {
        Self {
            http,
            upload_http,
            tokens,
            api: api.trim_end_matches('/').to_owned(),
            upload: upload.trim_end_matches('/').to_owned(),
            chunk: 256 * CHUNK_UNIT,
            stall: Duration::from_secs(60),
            answer: crate::http::ANSWER_TIMEOUT,
            multipart_max: MULTIPART_MAX,
            retry_pause: Duration::from_millis(500),
        }
    }

    /// The limit of a small request: its whole answer within [`RestDrive::answer`].
    fn small(&self) -> Limit<'static> {
        Limit::Whole(self.answer)
    }

    /// One attempt of `request` on `client`, within `limit`.
    async fn attempt(
        client: &reqwest::Client,
        mut request: reqwest::Request,
        limit: Limit<'_>,
    ) -> Attempt {
        let wait = match limit {
            Limit::Whole(d) => {
                // reqwest's own deadline covers the body read after the head too.
                *request.timeout_mut() = Some(d);
                d
            }
            Limit::Head(d) => d,
            Limit::Moving(moving) => return Self::attempt_moving(client, request, moving).await,
        };
        match tokio::time::timeout(wait, client.execute(request)).await {
            Ok(result) => Self::ended(result),
            Err(_) => Attempt::NoAnswer {
                cause: "no answer in time",
                timed_out: true,
                connect: false,
                error: SyncError::Offline(format!("no answer within {} ms", wait.as_millis())),
            },
        }
    }

    /// One attempt of a request with a body going up, judged by [`Moving`]: lost when no piece
    /// is taken for its window, or when the answer does not come its `answer` after the last
    /// piece. No total time: reqwest's deadline would count the body's too.
    async fn attempt_moving(
        client: &reqwest::Client,
        request: reqwest::Request,
        moving: &Moving,
    ) -> Attempt {
        moving.restart();
        let started = tokio::time::Instant::now();
        let mut sent = Box::pin(client.execute(request));
        loop {
            match tokio::time::timeout_at(moving.deadline(), &mut sent).await {
                Ok(result) => return Self::ended(result),
                Err(_) => {
                    let Some(why) = moving.overdue() else {
                        continue; // a piece went in meanwhile: wait on from it
                    };
                    let s = *moving.state.lock();
                    let (cause, window) = match why {
                        Overdue::Stopped => ("upload stopped moving", moving.window),
                        Overdue::Silent => ("no answer in time", moving.answer),
                    };
                    log::info!(
                        "drive: upload body: {} of {} bytes handed to the connection in {} ms, \
                         {}, nothing for {} ms",
                        s.handed,
                        moving.total,
                        started.elapsed().as_millis(),
                        if s.drained.is_some() {
                            "all handed over"
                        } else {
                            "not all handed over"
                        },
                        window.as_millis()
                    );
                    return Attempt::NoAnswer {
                        cause,
                        timed_out: true,
                        connect: false,
                        error: SyncError::Offline(format!("{cause} for {} ms", window.as_millis())),
                    };
                }
            }
        }
    }

    /// What an attempt that ended before its time ran out got.
    fn ended(result: Result<reqwest::Response, reqwest::Error>) -> Attempt {
        match result {
            Ok(r) => Attempt::Answer(r),
            Err(e) => Attempt::NoAnswer {
                cause: crate::http::transport_cause(&e),
                timed_out: e.is_timeout(),
                connect: e.is_connect(),
                error: SyncError::from(e),
            },
        }
    }

    /// Reads what `rest` reads of an answer (its body: a file's JSON, an error). Under a
    /// [`Limit::Moving`] the client has no read timeout, so the reading gets
    /// [`RestDrive::answer`] of its own.
    async fn finish<R>(
        &self,
        limit: Limit<'_>,
        rest: impl std::future::Future<Output = Result<R, SyncError>>,
    ) -> Result<R, SyncError> {
        match limit {
            Limit::Moving(_) => tokio::time::timeout(self.answer, rest)
                .await
                .unwrap_or_else(|_| {
                    Err(SyncError::Offline(format!(
                        "answer not read within {} ms",
                        self.answer.as_millis()
                    )))
                }),
            Limit::Whole(_) | Limit::Head(_) => rest.await,
        }
    }

    /// Sends the request `build` makes with the current token, each attempt within `limit`,
    /// retrying as the module says. Returns the response of the first attempt that is not
    /// retried (success or not).
    async fn send(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        limit: Limit<'_>,
    ) -> Result<reqwest::Response, SyncError> {
        match self.send_checked(build, limit, None).await? {
            Got::Answer(r) => Ok(r),
            Got::Found(_) => Err(SyncError::Request("a lookup where none was asked".into())),
        }
    }

    /// [`RestDrive::send`] for a request that makes something on Drive (a folder, a new file):
    /// before a retry, when the attempt before may have reached Drive (no answer for a request
    /// that went out, or a 5xx), `look` is asked whether it was made after all. Found: that is the
    /// answer, and no second copy is made.
    async fn send_checked(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        limit: Limit<'_>,
        look: Option<&Look<'_>>,
    ) -> Result<Got, SyncError> {
        let mut pause = self.retry_pause;
        let mut refreshed = false;
        let mut attempt = 1;
        // The attempt before got no answer: this one goes on a new connection.
        let mut fresh = false;
        loop {
            let started = std::time::Instant::now();
            let token = self.tokens.token().await?;
            let token_ms = started.elapsed().as_millis();
            let request = build(&token).build().map_err(SyncError::from)?;
            // Method, path and the list's query (`q`: folder ids and names): never the token.
            let q = request
                .url()
                .query_pairs()
                .find(|(k, _)| k == "q")
                .map(|(_, v)| format!(" q={}", v.chars().take(160).collect::<String>()))
                .unwrap_or_default();
            let what = format!("{} {}{q}", request.method(), request.url().path());
            // A body going up always takes a new connection (no pooled one that may be dead, and
            // the pooled client's read timeout would count the body's time).
            let new_connection = fresh || matches!(limit, Limit::Moving(_));
            let client = if new_connection {
                &self.upload_http
            } else {
                &self.http
            };
            let sent = std::time::Instant::now();
            let result = Self::attempt(client, request, limit).await;
            let ms = sent.elapsed().as_millis();
            let connection = if new_connection { "new" } else { "pooled" };
            log::debug!(
                "drive: {what} -> {} in {ms} ms (token {token_ms} ms, attempt {attempt}, \
                 {connection} connection)",
                match &result {
                    Attempt::Answer(r) => r.status().as_u16().to_string(),
                    Attempt::NoAnswer { cause, .. } => format!("error ({cause})"),
                },
            );
            let (retry, timed_out) = match &result {
                Attempt::Answer(r) if r.status().as_u16() == 401 && !refreshed => {
                    self.tokens.invalidate(&token).await;
                    refreshed = true;
                    continue;
                }
                Attempt::Answer(r) => (transient(r.status().as_u16()), false),
                Attempt::NoAnswer { timed_out, .. } => (true, *timed_out),
            };
            let response = match result {
                Attempt::Answer(r) => r,
                Attempt::NoAnswer {
                    cause,
                    error,
                    connect,
                    ..
                } => {
                    if attempt >= ATTEMPTS {
                        log::info!(
                            "drive: {what}: {cause} after {ms} ms, attempt {attempt} of \
                             {ATTEMPTS}: giving up"
                        );
                        return Err(error);
                    }
                    // A connection that never opened carried nothing to Drive.
                    if !connect {
                        if let Some(found) = Self::made_after_all(&what, look).await {
                            return Ok(Got::Found(found));
                        }
                    }
                    log::info!(
                        "drive: {what}: {cause} after {ms} ms, attempt {attempt} of {ATTEMPTS}: \
                         trying again on a new connection"
                    );
                    fresh = true;
                    attempt += 1;
                    // After a timeout the wait is already behind: no pause on top of it.
                    if !timed_out {
                        tokio::time::sleep(pause).await;
                        pause *= 2;
                    }
                    continue;
                }
            };
            fresh = false;
            if !retry || attempt >= ATTEMPTS {
                return Ok(Got::Answer(response));
            }
            let status = response.status().as_u16();
            // A rate-limit 403 is told apart from a refusal by its reason: read it.
            if status == 403 {
                let error = read_error(response).await;
                if !error.rate_limited() {
                    return Err(error.into_sync(0));
                }
            } else if status >= 500 {
                // A server error may come after the work was done.
                drop(response);
                if let Some(found) = Self::made_after_all(&what, look).await {
                    return Ok(Got::Found(found));
                }
            }
            attempt += 1;
            tokio::time::sleep(pause).await;
            pause *= 2;
        }
    }

    /// What an unanswered attempt of `what` may have made, asked of `look` (none: nothing to
    /// look for). A lookup that fails counts as not found: the request is sent again.
    async fn made_after_all(what: &str, look: Option<&Look<'_>>) -> Option<RemoteFile> {
        let look = look?;
        match look().await {
            Ok(Some(found)) => {
                log::info!(
                    "drive: {what}: made after all (found {}), not sent again",
                    found.id
                );
                Some(found)
            }
            Ok(None) => None,
            Err(e) => {
                log::info!("drive: {what}: could not look for what it may have made: {e}");
                None
            }
        }
    }

    /// The request `build` makes, which makes the file or folder its answer describes
    /// ([`RestDrive::send_checked`] with `look`).
    async fn make(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        needed: u64,
        limit: Limit<'_>,
        look: &Look<'_>,
    ) -> Result<RemoteFile, SyncError> {
        let response = match self.send_checked(build, limit, Some(look)).await? {
            Got::Found(file) => return Ok(file),
            Got::Answer(r) => r,
        };
        self.finish(limit, async {
            if !response.status().is_success() {
                return Err(read_error(response).await.into_sync(needed));
            }
            file_from(response).await
        })
        .await
    }

    /// The oldest folder named `name` in `parent` carrying every one of `props`: one a
    /// `create_folder` with no answer made after all.
    async fn made_folder(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
    ) -> Result<Option<RemoteFile>, SyncError> {
        let found = self
            .list_query(format!(
                "{} in parents and name = {} and mimeType = {} and trashed = false",
                quoted(parent),
                quoted(name),
                quoted(FOLDER_MIME)
            ))
            .await?;
        Ok(found.into_iter().find(|f| {
            props
                .iter()
                .all(|(k, v)| f.app_properties.get(k) == Some(v))
        }))
    }

    /// The oldest file named `name` in `parent` holding the content of MD5 `md5`: one a new
    /// file's upload with no answer made after all.
    async fn made_file(
        &self,
        parent: &str,
        name: &str,
        md5: &str,
    ) -> Result<Option<RemoteFile>, SyncError> {
        let found = self
            .list_query(format!(
                "{} in parents and name = {} and trashed = false",
                quoted(parent),
                quoted(name)
            ))
            .await?;
        Ok(found
            .into_iter()
            .find(|f| !f.folder && f.md5.as_deref() == Some(md5)))
    }

    async fn json<R: for<'de> Deserialize<'de>>(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        needed: u64,
    ) -> Result<R, SyncError> {
        self.json_within(build, needed, self.small()).await
    }

    async fn json_within<R: for<'de> Deserialize<'de>>(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        needed: u64,
        limit: Limit<'_>,
    ) -> Result<R, SyncError> {
        let response = self.send(build, limit).await?;
        self.finish(limit, async {
            if !response.status().is_success() {
                return Err(read_error(response).await.into_sync(needed));
            }
            let bytes = response.bytes().await?;
            serde_json::from_slice(&bytes)
                .map_err(|e| SyncError::Request(format!("Drive reply not understood: {e}")))
        })
        .await
    }

    async fn file(
        &self,
        build: impl Fn(&Secret) -> reqwest::RequestBuilder,
        needed: u64,
    ) -> Result<RemoteFile, SyncError> {
        self.json::<FileJson>(build, needed).await?.into_remote()
    }

    /// The next piece of a download's body (`None`: the end); fails when nothing comes for
    /// [`RestDrive::stall`].
    async fn next_piece(
        &self,
        response: &mut reqwest::Response,
    ) -> Result<Option<impl std::ops::Deref<Target = [u8]>>, SyncError> {
        match tokio::time::timeout(self.stall, response.chunk()).await {
            Ok(Ok(piece)) => Ok(piece),
            Ok(Err(e)) => {
                log::info!(
                    "drive: a download stopped: {}",
                    crate::http::transport_cause(&e)
                );
                Err(e.into())
            }
            Err(_) => {
                log::info!(
                    "drive: a download brought nothing for {} s",
                    self.stall.as_secs()
                );
                Err(SyncError::Offline(format!(
                    "download stopped for {} s",
                    self.stall.as_secs()
                )))
            }
        }
    }

    fn files_url(&self) -> String {
        format!("{}/files", self.api)
    }

    async fn list_query(&self, q: String) -> Result<Vec<RemoteFile>, SyncError> {
        let mut out = Vec::new();
        let mut page: Option<String> = None;
        loop {
            let fields = format!("nextPageToken,files({FILE_FIELDS})");
            let page_now = page.clone();
            let list: ListJson = self
                .json(
                    |t| {
                        let mut query = vec![
                            ("q", q.as_str()),
                            ("fields", fields.as_str()),
                            ("pageSize", "1000"),
                            ("orderBy", "createdTime"),
                            ("spaces", "drive"),
                        ];
                        if let Some(p) = &page_now {
                            query.push(("pageToken", p.as_str()));
                        }
                        self.http
                            .get(self.files_url())
                            .bearer_auth(t.expose())
                            .query(&query)
                    },
                    0,
                )
                .await?;
            for f in list.files {
                out.push(f.into_remote()?);
            }
            match list.next_page_token {
                Some(p) => page = Some(p),
                None => return Ok(out),
            }
        }
    }

    /// Creates (`id` `None`, `new_in` its parent and name) or updates a file with `content`, by
    /// the protocol its size calls for.
    async fn upload(
        &self,
        id: Option<&str>,
        new_in: Option<(&str, &str)>,
        metadata: Json,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        let size = content.len();
        if size <= self.multipart_max {
            let bytes = content.read_all().await?;
            return self.multipart(id, new_in, &metadata, bytes).await;
        }
        let started = tokio::time::Instant::now();
        let mut restarts = 0;
        // The session of an upload the app interrupted (a restart), if its content is the same.
        let kept = content.resume().map(|keeper| Kept {
            keeper,
            target: upload_target(id, new_in),
            metadata: super::md5_hex(metadata.to_string().as_bytes()),
        });
        let mut resumed = match &kept {
            Some(kept) => match self.resume_session(kept, &content, size).await? {
                Resumed::Done(file) => return Ok(file),
                Resumed::At(session, from) => Some((session, from)),
                Resumed::Fresh => None,
            },
            None => None,
        };
        loop {
            let (session, from) = match resumed.take() {
                Some(resumed) => resumed,
                None => {
                    let md5 = match &kept {
                        Some(_) => Some(content.md5().await?),
                        None => None,
                    };
                    let opening = tokio::time::Instant::now();
                    let session = self.open_session(id, &metadata, size).await?;
                    // Info: a release build's log says where the time before the first byte went
                    // (#237).
                    log::info!(
                        "drive: upload of {size} bytes: session opened in {} ms",
                        opening.elapsed().as_millis()
                    );
                    if let (Some(kept), Some(md5)) = (&kept, md5) {
                        // Written before the first chunk: a restart from here on finds it.
                        kept.keeper.keeper().keep(
                            &kept.target,
                            &PendingUpload {
                                session: session.expose().to_owned(),
                                size,
                                md5,
                                metadata: kept.metadata.clone(),
                                opened: crate::time::now_ms(),
                            },
                        );
                    }
                    (session, 0)
                }
            };
            let sent = self.send_chunks(&session, &content, size, from).await;
            if let Some(kept) = &kept {
                // Done, or the session is no use any more, or the user stopped it: nothing is
                // kept. A failure that leaves the session alive (offline, a refusal) keeps it:
                // the next upload of this file asks Drive where it stands.
                if matches!(
                    sent,
                    Ok(_)
                        | Err(Interrupted::SessionGone | Interrupted::Failed(SyncError::Cancelled))
                ) {
                    kept.keeper.keeper().forget(&kept.target);
                }
            }
            match sent {
                Err(Interrupted::SessionGone) if restarts < 2 => restarts += 1,
                Err(Interrupted::SessionGone) => {
                    return Err(SyncError::Request("upload session lost".into()));
                }
                Err(Interrupted::Failed(e)) => return Err(e),
                Ok(file) => {
                    let secs = started.elapsed().as_secs_f64();
                    // The per-file line is the sync's (`cloud: Push <path>`, sync.rs); this one
                    // keeps the session restarts for a diagnosis.
                    log::info!(
                        "drive: uploaded {size} bytes in {secs:.1} s ({:.0} KiB/s, sessions \
                         restarted {restarts})",
                        size as f64 / 1024.0 / secs.max(0.001)
                    );
                    return Ok(file);
                }
            }
        }
    }

    /// A small file in one request. A new one (`new_in`: its parent and name) is looked for
    /// before a retry ([`RestDrive::send_checked`]): an attempt with no answer may have made it.
    async fn multipart(
        &self,
        id: Option<&str>,
        new_in: Option<(&str, &str)>,
        metadata: &Json,
        bytes: Vec<u8>,
    ) -> Result<RemoteFile, SyncError> {
        let md5 = super::md5_hex(&bytes);
        let boundary = format!(
            "emudome-{}",
            crate::oauth::random_token(12)?.replace(['-', '_'], "x")
        );
        let mut body = format!(
            "--{boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n\
             --{boundary}\r\ncontent-type: application/octet-stream\r\n\r\n"
        )
        .into_bytes();
        body.extend_from_slice(&bytes);
        body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
        let size = bytes.len() as u64;
        let url = self.upload_url(id);
        // The body goes up in small pieces, and the attempt is judged by how they move
        // ([`Moving`]): the same window for a stopped body and for a missing answer.
        let body = Arc::new(body);
        let moving = Arc::new(Moving::new(self.answer, self.answer, body.len() as u64));
        let limit = Limit::Moving(moving.as_ref());
        let build = |t: &Secret| {
            self.request(id, &url)
                .bearer_auth(t.expose())
                .query(&[("uploadType", "multipart"), ("fields", FILE_FIELDS)])
                .header(
                    reqwest::header::CONTENT_TYPE,
                    format!("multipart/related; boundary={boundary}"),
                )
                .header(reqwest::header::CONTENT_LENGTH, body.len())
                .body(reqwest::Body::wrap_stream(moving.pieces(body.clone())))
        };
        match new_in {
            Some((parent, name)) => {
                let look = || self.made_file(parent, name, &md5).boxed();
                self.make(build, size, limit, &look).await
            }
            // New content of an existing file: sent again as it is, the same file either way.
            None => self
                .json_within::<FileJson>(build, size, limit)
                .await?
                .into_remote(),
        }
    }

    fn upload_url(&self, id: Option<&str>) -> String {
        match id {
            Some(id) => format!("{}/files/{id}", self.upload),
            None => format!("{}/files", self.upload),
        }
    }

    /// POST for a new file, PATCH for new content of an existing one.
    fn request(&self, id: Option<&str>, url: &str) -> reqwest::RequestBuilder {
        match id {
            Some(_) => self.http.patch(url),
            None => self.http.post(url),
        }
    }

    async fn open_session(
        &self,
        id: Option<&str>,
        metadata: &Json,
        size: u64,
    ) -> Result<Secret, SyncError> {
        let url = self.upload_url(id);
        let response = self
            .send(
                |t| {
                    self.request(id, &url)
                        .bearer_auth(t.expose())
                        .query(&[("uploadType", "resumable"), ("fields", FILE_FIELDS)])
                        .header("X-Upload-Content-Type", "application/octet-stream")
                        .header("X-Upload-Content-Length", size.to_string())
                        .json(metadata)
                },
                self.small(),
            )
            .await?;
        if !response.status().is_success() {
            return Err(read_error(response).await.into_sync(size));
        }
        response
            .headers()
            .get(reqwest::header::LOCATION)
            .and_then(|v| v.to_str().ok())
            .map(|v| Secret::new(v.to_owned()))
            .ok_or_else(|| SyncError::Request("no upload session URL".into()))
    }

    /// What the kept session of this upload comes to (a restart interrupted it): the session
    /// asked where it stands (`PUT` with `Content-Range: bytes */<size>`) when the content is
    /// the one it was opened for, else forgotten.
    ///
    /// - the content changed (size, MD5) or the request's metadata did: forgotten, a new session;
    /// - 200 / 201: the file is complete already ([`Resumed::Done`]);
    /// - 308: goes on from the byte after `Range` (none: from 0, on the same session);
    /// - 404 / 410, or any answer that is not one of these: forgotten, a new session;
    /// - no answer (offline): the error, the record kept for the next time.
    ///
    /// Drive makes the file only when a session completes, so dropping one leaves nothing
    /// half made. The session URL is never logged, only that it was resumed and where.
    async fn resume_session(
        &self,
        kept: &Kept<'_>,
        content: &Content,
        size: u64,
    ) -> Result<Resumed, SyncError> {
        let keeper = kept.keeper.keeper();
        let Some(pending) = keeper.recall(&kept.target) else {
            return Ok(Resumed::Fresh);
        };
        if pending.size != size || pending.metadata != kept.metadata {
            keeper.forget(&kept.target);
            return Ok(Resumed::Fresh);
        }
        if content.md5().await? != pending.md5 {
            log::info!("drive: the file changed since its upload began: starting again");
            keeper.forget(&kept.target);
            return Ok(Resumed::Fresh);
        }
        let session = Secret::new(pending.session);
        match self.session_status(&session, size).await {
            Ok(Status::Done(file)) => {
                log::info!("drive: the interrupted upload of {size} bytes had completed");
                keeper.forget(&kept.target);
                Ok(Resumed::Done(*file))
            }
            Ok(Status::At(at)) if at < size => {
                log::info!("drive: upload of {size} bytes resumed at {at}");
                Ok(Resumed::At(session, at))
            }
            Ok(Status::At(_) | Status::Gone) => {
                keeper.forget(&kept.target);
                Ok(Resumed::Fresh)
            }
            Err(e @ (SyncError::Offline(_) | SyncError::Cancelled)) => Err(e),
            Err(_) => {
                keeper.forget(&kept.target);
                Ok(Resumed::Fresh)
            }
        }
    }

    /// Sends the content from `from` (what the session holds), chunk by chunk.
    async fn send_chunks(
        &self,
        session: &Secret,
        content: &Content,
        size: u64,
        from: u64,
    ) -> Result<RemoteFile, Interrupted> {
        let mut offset = from;
        let mut failures = 0;
        let mut pause = self.retry_pause;
        loop {
            let end = (offset + self.chunk).min(size);
            let lost = match self.put_chunk(session, content, offset, end, size).await {
                Err(Chunk::Unreadable(e)) => return Err(Interrupted::Failed(e)),
                Err(Chunk::Lost) => true,
                Ok(r) => match r.status().as_u16() {
                    200 | 201 => return file_from(r).await.map_err(Interrupted::Failed),
                    308 => {
                        offset = next_offset(&r);
                        failures = 0;
                        continue;
                    }
                    404 | 410 => return Err(Interrupted::SessionGone),
                    s if transient(s) => true,
                    _ => {
                        return Err(Interrupted::Failed(read_error(r).await.into_sync(size)));
                    }
                },
            };
            if lost {
                failures += 1;
                if failures >= ATTEMPTS {
                    return Err(Interrupted::Failed(SyncError::Offline(
                        "upload interrupted".into(),
                    )));
                }
                tokio::time::sleep(pause).await;
                pause *= 2;
                // Where does the session stand now?
                match self.session_status(session, size).await {
                    Ok(Status::Done(file)) => return Ok(*file),
                    Ok(Status::At(at)) => offset = at,
                    Ok(Status::Gone) => return Err(Interrupted::SessionGone),
                    Err(_) => {} // still offline: try the same chunk again
                }
            }
        }
    }

    /// Bytes `offset..end` of `content` to the session, streamed a [`PIECE`] at a time as the
    /// connection takes them. Ends as [`Chunk::Lost`] when the connection fails or nothing moves
    /// for [`RestDrive::stall`]; as [`Chunk::Unreadable`] when the content cannot be read (or
    /// its X was pressed: [`SyncError::Cancelled`]).
    async fn put_chunk(
        &self,
        session: &Secret,
        content: &Content,
        offset: u64,
        end: u64,
        size: u64,
    ) -> Result<reqwest::Response, Chunk> {
        let moved = Arc::new(Mutex::new(tokio::time::Instant::now()));
        let unreadable: Arc<Mutex<Option<SyncError>>> = Arc::new(Mutex::new(None));
        // When the connection took its first piece (connected, TLS done) and asked for one past
        // the last (the whole body handed over): what the log tells of a slow chunk.
        let clock: Arc<Mutex<ChunkClock>> = Arc::default();
        let pieces = futures_util::stream::try_unfold(
            (
                content.clone(),
                offset,
                moved.clone(),
                unreadable.clone(),
                clock.clone(),
            ),
            move |(content, at, moved, unreadable, clock)| async move {
                let now = tokio::time::Instant::now();
                if at >= end {
                    clock.lock().drained.get_or_insert(now);
                    return Ok(None);
                }
                clock.lock().first.get_or_insert(now);
                let n = PIECE.min(end - at);
                match content.read_range(at, n).await {
                    Ok(bytes) => {
                        *moved.lock() = tokio::time::Instant::now();
                        Ok(Some((bytes, (content, at + n, moved, unreadable, clock))))
                    }
                    Err(e) => {
                        *unreadable.lock() = Some(e);
                        Err(std::io::Error::other(
                            "the upload's content could not be read",
                        ))
                    }
                }
            },
        );
        let started = tokio::time::Instant::now();
        let mut sent = Box::pin(
            self.upload_http
                .put(session.expose())
                .header(
                    reqwest::header::CONTENT_RANGE,
                    format!("bytes {offset}-{}/{size}", end - 1),
                )
                .header(reqwest::header::CONTENT_LENGTH, end - offset)
                .body(reqwest::Body::wrap_stream(pieces))
                .send(),
        );
        let result = loop {
            let until = *moved.lock() + self.stall;
            match tokio::time::timeout_at(until, &mut sent).await {
                Ok(result) => break result,
                Err(_) if moved.lock().elapsed() >= self.stall => {
                    log::info!(
                        "drive: upload chunk {offset}-{end} of {size}: nothing moved for {} s",
                        self.stall.as_secs()
                    );
                    return Err(Chunk::Lost);
                }
                Err(_) => {} // a piece went in meanwhile: wait on from it
            }
        };
        if let Some(e) = unreadable.lock().take() {
            return Err(Chunk::Unreadable(e));
        }
        let ms = started.elapsed().as_millis();
        let since = |at: Option<tokio::time::Instant>| {
            at.map_or_else(
                || "-".to_owned(),
                |at| {
                    at.saturating_duration_since(started)
                        .as_millis()
                        .to_string()
                },
            )
        };
        let times = *clock.lock();
        // Info: one line per chunk (64 MiB), so a release build's log tells a slow line (the
        // body handed over late) from a slow answer (Drive late after the last byte), #237.
        log::info!(
            "drive: upload chunk {offset}-{end} of {size} -> {} in {ms} ms ({} KiB/s; first \
             piece taken at {} ms, body handed over at {} ms)",
            result
                .as_ref()
                .map_or_else(|_| "error".to_owned(), |r| r.status().as_u16().to_string()),
            u128::from(end - offset) * 1000 / 1024 / ms.max(1),
            since(times.first),
            since(times.drained),
        );
        result.map_err(|_| Chunk::Lost)
    }

    /// Where the session stands, asked on a new connection (the chunk's was lost) within
    /// [`RestDrive::answer`].
    async fn session_status(&self, session: &Secret, size: u64) -> Result<Status, SyncError> {
        let r = self
            .upload_http
            .put(session.expose())
            .header(reqwest::header::CONTENT_RANGE, format!("bytes */{size}"))
            .header(reqwest::header::CONTENT_LENGTH, "0")
            .timeout(self.answer)
            .send()
            .await?;
        match r.status().as_u16() {
            200 | 201 => Ok(Status::Done(Box::new(file_from(r).await?))),
            308 => Ok(Status::At(next_offset(&r))),
            404 | 410 => Ok(Status::Gone),
            _ => Err(read_error(r).await.into_sync(size)),
        }
    }
}

/// The upload's place in the app's keeper of sessions.
struct Kept<'a> {
    keeper: &'a Resume,
    /// `create:<parent>/<name>` or `update:<id>` ([`upload_target`]).
    target: String,
    /// MD5 of the metadata sent to open the session.
    metadata: String,
}

/// What a kept session comes to ([`RestDrive::resume_session`]).
enum Resumed {
    /// Drive had the whole file already.
    Done(RemoteFile),
    /// The session holds the first bytes; go on from the second number.
    At(Secret, u64),
    /// Nothing to go on from: open a new session.
    Fresh,
}

enum Interrupted {
    /// Drive no longer knows the session: start a new one.
    SessionGone,
    Failed(SyncError),
}

/// When a chunk's body was read: its first piece, and the end of the body.
#[derive(Clone, Copy, Default)]
struct ChunkClock {
    first: Option<tokio::time::Instant>,
    drained: Option<tokio::time::Instant>,
}

/// How a chunk's request ended when it got no answer.
enum Chunk {
    /// The connection failed or stalled: ask the session where it stands.
    Lost,
    /// The content could not be read, or the upload was stopped: the upload ends.
    Unreadable(SyncError),
}

enum Status {
    Done(Box<RemoteFile>),
    At(u64),
    Gone,
}

/// The byte after the last one the session holds (`Range: bytes=0-<last>`); none yet: 0.
fn next_offset(r: &reqwest::Response) -> u64 {
    r.headers()
        .get(reqwest::header::RANGE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.rsplit('-').next())
        .and_then(|last| last.trim().parse::<u64>().ok())
        .map_or(0, |last| last + 1)
}

async fn file_from(r: reqwest::Response) -> Result<RemoteFile, SyncError> {
    let bytes = r.bytes().await?;
    serde_json::from_slice::<FileJson>(&bytes)
        .map_err(|e| SyncError::Request(format!("Drive reply not understood: {e}")))?
        .into_remote()
}

/// 429, 5xx and 403 (a 403 is retried only for a rate-limit reason, checked by the caller).
fn transient(status: u16) -> bool {
    status == 429 || status == 403 || (500..600).contains(&status)
}

/// Drive's error body: `{ "error": { "code", "message", "errors": [{ "reason" }] } }`.
struct DriveError {
    status: u16,
    reason: String,
    message: String,
}

impl DriveError {
    fn rate_limited(&self) -> bool {
        matches!(
            self.reason.as_str(),
            "rateLimitExceeded" | "userRateLimitExceeded"
        )
    }

    fn into_sync(self, needed: u64) -> SyncError {
        match (self.status, self.reason.as_str()) {
            (401, _) => SyncError::AccessExpired,
            (403, "storageQuotaExceeded") | (403, "quotaExceeded") => SyncError::QuotaFull {
                needed,
                available: 0,
            },
            (404, _) => SyncError::NotFound(self.message),
            _ => SyncError::Request(format!(
                "HTTP {} {}: {}",
                self.status, self.reason, self.message
            )),
        }
    }
}

async fn read_error(r: reqwest::Response) -> DriveError {
    let status = r.status().as_u16();
    let body: Json = r
        .bytes()
        .await
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or(Json::Null);
    let error = &body["error"];
    DriveError {
        status,
        reason: error["errors"][0]["reason"]
            .as_str()
            .unwrap_or("")
            .to_owned(),
        message: error["message"].as_str().unwrap_or("").to_owned(),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FileJson {
    id: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    parents: Vec<String>,
    #[serde(default)]
    mime_type: String,
    md5_checksum: Option<String>,
    /// int64 as a string.
    size: Option<String>,
    modified_time: Option<String>,
    #[serde(default)]
    app_properties: Properties,
}

impl FileJson {
    fn into_remote(self) -> Result<RemoteFile, SyncError> {
        let size = match self.size {
            Some(s) => Some(
                s.parse()
                    .map_err(|_| SyncError::Request(format!("Drive file size {s:?}")))?,
            ),
            None => None,
        };
        Ok(RemoteFile {
            folder: self.mime_type == FOLDER_MIME,
            id: self.id,
            name: self.name,
            parents: self.parents,
            md5: self.md5_checksum.map(|m| m.to_ascii_lowercase()),
            size,
            modified: self
                .modified_time
                .as_deref()
                .and_then(crate::time::parse_rfc3339)
                .unwrap_or(0),
            app_properties: self.app_properties,
        })
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListJson {
    #[serde(default)]
    files: Vec<FileJson>,
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AboutJson {
    storage_quota: Option<QuotaJson>,
    user: Option<UserJson>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QuotaJson {
    limit: Option<String>,
    usage: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct UserJson {
    display_name: Option<String>,
    email_address: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StartJson {
    start_page_token: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChangesJson {
    #[serde(default)]
    changes: Vec<ChangeJson>,
    next_page_token: Option<String>,
    new_start_page_token: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChangeJson {
    file_id: String,
    #[serde(default)]
    removed: bool,
    file: Option<FileJson>,
}

/// A name inside a Drive query string: `\` and `'` escaped.
fn quoted(text: &str) -> String {
    format!("'{}'", text.replace('\\', "\\\\").replace('\'', "\\'"))
}

/// The query for the children of any of `parents`, not trashed.
fn in_parents_query(parents: &[String]) -> String {
    let any: Vec<String> = parents
        .iter()
        .map(|p| format!("{} in parents", quoted(p)))
        .collect();
    format!("({}) and trashed = false", any.join(" or "))
}

impl<T: TokenSource> DriveApi for RestDrive<T> {
    async fn list(&self, parent: &str) -> Result<Vec<RemoteFile>, SyncError> {
        self.list_query(format!("{} in parents and trashed = false", quoted(parent)))
            .await
    }

    async fn list_in(&self, parents: &[String]) -> Result<Vec<RemoteFile>, SyncError> {
        if parents.is_empty() {
            return Ok(Vec::new());
        }
        self.list_query(in_parents_query(parents)).await
    }

    async fn find(&self, parent: &str, name: &str) -> Result<Option<RemoteFile>, SyncError> {
        let found = self
            .list_query(format!(
                "{} in parents and name = {} and trashed = false",
                quoted(parent),
                quoted(name)
            ))
            .await?;
        Ok(found.into_iter().next())
    }

    async fn get(&self, id: &str) -> Result<RemoteFile, SyncError> {
        let url = format!("{}/{id}", self.files_url());
        self.file(
            |t| {
                self.http
                    .get(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", FILE_FIELDS)])
            },
            0,
        )
        .await
    }

    async fn find_tagged(&self, key: &str, value: &str) -> Result<Vec<RemoteFile>, SyncError> {
        self.list_query(format!(
            "appProperties has {{ key={} and value={} }} and mimeType = {} and trashed = false",
            quoted(key),
            quoted(value),
            quoted(FOLDER_MIME)
        ))
        .await
    }

    async fn rename(&self, id: &str, name: &str) -> Result<RemoteFile, SyncError> {
        let url = format!("{}/{id}", self.files_url());
        let body = json!({ "name": name });
        self.file(
            |t| {
                self.http
                    .patch(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", FILE_FIELDS)])
                    .json(&body)
            },
            0,
        )
        .await
    }

    async fn create_folder(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
    ) -> Result<RemoteFile, SyncError> {
        let body = json!({ "name": name, "mimeType": FOLDER_MIME, "parents": [parent],
                           "appProperties": props });
        let url = self.files_url();
        let look = || self.made_folder(parent, name, props).boxed();
        self.make(
            |t| {
                self.http
                    .post(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", FILE_FIELDS)])
                    .json(&body)
            },
            0,
            self.small(),
            &look,
        )
        .await
    }

    async fn create(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        let metadata = json!({ "name": name, "parents": [parent], "appProperties": props });
        self.upload(None, Some((parent, name)), metadata, content)
            .await
    }

    async fn update(
        &self,
        id: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        self.upload(Some(id), None, json!({ "appProperties": props }), content)
            .await
    }

    async fn set_properties(
        &self,
        id: &str,
        props: &BTreeMap<String, Option<String>>,
    ) -> Result<RemoteFile, SyncError> {
        let url = format!("{}/{id}", self.files_url());
        let body = json!({ "appProperties": props });
        self.file(
            |t| {
                self.http
                    .patch(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", FILE_FIELDS)])
                    .json(&body)
            },
            0,
        )
        .await
    }

    async fn copy(&self, id: &str, parent: &str, name: &str) -> Result<RemoteFile, SyncError> {
        let url = format!("{}/{id}/copy", self.files_url());
        let body = json!({ "name": name, "parents": [parent] });
        self.file(
            |t| {
                self.http
                    .post(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", FILE_FIELDS)])
                    .json(&body)
            },
            0,
        )
        .await
    }

    async fn download(&self, id: &str) -> Result<Vec<u8>, SyncError> {
        let url = format!("{}/{id}", self.files_url());
        let mut response = self
            .send(
                |t| {
                    self.http
                        .get(&url)
                        .bearer_auth(t.expose())
                        .query(&[("alt", "media")])
                },
                Limit::Head(self.answer),
            )
            .await?;
        if !response.status().is_success() {
            return Err(read_error(response).await.into_sync(0));
        }
        let mut bytes = Vec::new();
        while let Some(piece) = self.next_piece(&mut response).await? {
            bytes.extend_from_slice(&piece);
        }
        Ok(bytes)
    }

    async fn download_to(
        &self,
        id: &str,
        to: &Path,
        progress: &(dyn Fn(u64) + Send + Sync),
    ) -> Result<Downloaded, SyncError> {
        use md5::{Digest, Md5};
        let url = format!("{}/{id}", self.files_url());
        let mut response = self
            .send(
                |t| {
                    self.http
                        .get(&url)
                        .bearer_auth(t.expose())
                        .query(&[("alt", "media")])
                },
                Limit::Head(self.answer),
            )
            .await?;
        if !response.status().is_success() {
            return Err(read_error(response).await.into_sync(0));
        }
        let local = |e: std::io::Error| SyncError::local(to, &e);
        let mut file = tokio::fs::File::create(to).await.map_err(local)?;
        let mut md5 = Md5::new();
        let mut size = 0u64;
        while let Some(chunk) = self.next_piece(&mut response).await? {
            md5.update(&chunk[..]);
            file.write_all(&chunk[..]).await.map_err(local)?;
            size += chunk.len() as u64;
            progress(size);
        }
        file.flush().await.map_err(local)?;
        file.sync_all().await.map_err(local)?;
        Ok(Downloaded {
            md5: hex(&md5.finalize()),
            size,
        })
    }

    async fn list_all(&self) -> Result<Vec<RemoteFile>, SyncError> {
        self.list_query("trashed = false".to_owned()).await
    }

    async fn trash(&self, id: &str) -> Result<(), SyncError> {
        let url = format!("{}/{id}", self.files_url());
        let body = json!({ "trashed": true });
        self.file(
            |t| {
                self.http
                    .patch(&url)
                    .bearer_auth(t.expose())
                    .query(&[("fields", "id")])
                    .json(&body)
            },
            0,
        )
        .await
        .map(|_| ())
    }

    async fn quota(&self) -> Result<Quota, SyncError> {
        let url = format!("{}/about", self.api);
        let about: AboutJson = self
            .json(
                |t| {
                    self.http
                        .get(&url)
                        .bearer_auth(t.expose())
                        .query(&[("fields", "storageQuota(limit,usage)")])
                },
                0,
            )
            .await?;
        let q = about
            .storage_quota
            .ok_or_else(|| SyncError::Request("no storageQuota in the reply".into()))?;
        let number = |s: Option<String>| s.and_then(|s| s.parse::<u64>().ok());
        Ok(Quota {
            limit: number(q.limit),
            usage: number(q.usage).unwrap_or(0),
        })
    }

    async fn account(&self) -> Result<Account, SyncError> {
        let url = format!("{}/about", self.api);
        let about: AboutJson = self
            .json(
                |t| {
                    self.http
                        .get(&url)
                        .bearer_auth(t.expose())
                        .query(&[("fields", "user(displayName,emailAddress)")])
                },
                0,
            )
            .await?;
        let user = about.user.unwrap_or(UserJson {
            display_name: None,
            email_address: None,
        });
        Ok(Account {
            name: user.display_name,
            email: user.email_address,
        })
    }

    async fn changes_start(&self) -> Result<String, SyncError> {
        let url = format!("{}/changes/startPageToken", self.api);
        let start: StartJson = self
            .json(|t| self.http.get(&url).bearer_auth(t.expose()), 0)
            .await?;
        Ok(start.start_page_token)
    }

    async fn changes(&self, token: &str) -> Result<ChangesPage, SyncError> {
        let url = format!("{}/changes", self.api);
        let fields =
            format!("nextPageToken,newStartPageToken,changes(fileId,removed,file({FILE_FIELDS}))");
        let page: ChangesJson = self
            .json(
                |t| {
                    self.http.get(&url).bearer_auth(t.expose()).query(&[
                        ("pageToken", token),
                        ("fields", fields.as_str()),
                        ("spaces", "drive"),
                        ("includeRemoved", "true"),
                        ("pageSize", "1000"),
                    ])
                },
                0,
            )
            .await?;
        let mut changes = Vec::new();
        for c in page.changes {
            changes.push(Change {
                file_id: c.file_id,
                removed: c.removed,
                file: c.file.map(FileJson::into_remote).transpose()?,
            });
        }
        Ok(ChangesPage {
            changes,
            next_page: page.next_page_token,
            new_start: page.new_start_page_token,
        })
    }
}

/// A fixed token: tests, and the probe after its own sign-in.
pub struct StaticToken(pub Secret);

impl TokenSource for StaticToken {
    async fn token(&self) -> Result<Secret, SyncError> {
        Ok(self.0.clone())
    }

    async fn invalidate(&self, _refused: &Secret) {}
}

#[cfg(test)]
mod tests;
