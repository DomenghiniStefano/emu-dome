//! Google Drive as the sync sees it: the [`DriveApi`] trait, its REST v3 implementation
//! ([`rest::RestDrive`]) and an in-memory one for the tests ([`fake::FakeDrive`]), so the sync
//! logic is tested without the network.
//!
//! Only what the `drive.file` scope allows: the files EmuDome created. Files are compared by
//! their `md5Checksum`, never by downloading them; `appProperties` (private to the app) carry
//! the game id, the device, the play time and the core version.

use std::collections::BTreeMap;
use std::future::Future;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::oauth::Secret;
use crate::SyncError;

pub mod fake;
pub mod rest;
pub mod stoppable;

/// Drive's MIME type of a folder.
pub const FOLDER_MIME: &str = "application/vnd.google-apps.folder";

/// The id of the user's «My Drive» in requests.
pub const ROOT: &str = "root";

/// The most folders one [`DriveApi::list_in`] call is given: its query names each one, and
/// Drive refuses a query that is too long (40 ids stay near 2 KB).
pub const LIST_PARENTS_MAX: usize = 40;

/// `appProperties` of a file or folder.
pub type Properties = BTreeMap<String, String>;

/// A file or folder on Drive.
#[derive(Clone, Debug, PartialEq, Eq, Default)]
pub struct RemoteFile {
    pub id: String,
    pub name: String,
    pub parents: Vec<String>,
    pub folder: bool,
    /// Lowercase hex; files only (Drive gives none for folders).
    pub md5: Option<String>,
    pub size: Option<u64>,
    /// `modifiedTime`, Unix ms.
    pub modified: u64,
    pub app_properties: Properties,
}

/// What a new or updated file holds.
#[derive(Clone, Debug)]
pub enum Content {
    Bytes(Vec<u8>),
    /// Read from the disk in chunks: a file too big to hold in memory (a 3DS state, a game).
    File {
        path: PathBuf,
        size: u64,
        /// Told the bytes that went to the connection as the upload reads its pieces (a save's
        /// push follows it, #237); `None`: nobody follows it.
        sent: Option<Sent>,
        /// Where the upload's session is kept across a restart ([`Resume`]); `None`: not kept.
        resume: Option<Resume>,
    },
    /// A game file the app opened ([`GameSource`]): read through its descriptor, in chunks.
    Source(Arc<GameSource>),
}

/// Who follows a [`Content::File`] going up: told, before each range is read, the bytes before
/// it (what went to the connection: a resumable upload reads a piece only once the connection
/// took the one before). After a lost chunk the upload goes on from what Drive holds, so the
/// number can go back.
#[derive(Clone)]
pub struct Sent(Arc<dyn Fn(u64) + Send + Sync>);

impl Sent {
    pub fn new(tell: impl Fn(u64) + Send + Sync + 'static) -> Self {
        Self(Arc::new(tell))
    }
}

impl std::fmt::Debug for Sent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Sent")
    }
}

/// An open resumable upload session, kept by the app so that a restart goes on from what Drive
/// holds ([`UploadKeeper`]). The session URL is a credential of its own: never logged.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingUpload {
    /// The session URL Drive gave (`Location` of the opening request).
    pub session: String,
    /// Bytes of the content the session was opened for.
    pub size: u64,
    /// Lowercase hex MD5 of that content: the file the session represents.
    pub md5: String,
    /// MD5 of the metadata the session was opened with (name, parents, properties): what the
    /// file will be named and tagged when the session completes.
    pub metadata: String,
    /// When the session was opened, Unix ms (Drive forgets a session after a week).
    pub opened: u64,
}

impl std::fmt::Debug for PendingUpload {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PendingUpload")
            .field("size", &self.size)
            .field("md5", &self.md5)
            .field("opened", &self.opened)
            .finish_non_exhaustive()
    }
}

/// Where the open session of a resumable upload is kept, one per target (`create:<parent>/<name>`
/// or `update:<id>`, as the REST client names it): the service keeps them in `sync/state.json`,
/// so an upload interrupted by a restart goes on from the bytes Drive holds. Calls are short and
/// never fail: a record that could not be written is logged by the keeper and the upload simply
/// starts from the first byte next time.
pub trait UploadKeeper: Send + Sync {
    /// The session kept for `target`, if any and still young enough to be worth asking about.
    fn recall(&self, target: &str) -> Option<PendingUpload>;
    /// Keeps `pending` as the session of `target`, replacing the one there.
    fn keep(&self, target: &str, pending: &PendingUpload);
    /// The upload of `target` is done, given up or stopped: nothing is kept for it.
    fn forget(&self, target: &str);
}

/// What a resumable upload is about, as the [`UploadKeeper`] names it: one per file. An update
/// is its file id; a new file its parent and name.
pub fn upload_target(id: Option<&str>, new_in: Option<(&str, &str)>) -> String {
    match (id, new_in) {
        (Some(id), _) => format!("update:{id}"),
        (None, Some((parent, name))) => format!("create:{parent}/{name}"),
        (None, None) => "create:".to_owned(),
    }
}

/// A shared [`UploadKeeper`], carried by the content that goes up.
#[derive(Clone)]
pub struct Resume(Arc<dyn UploadKeeper>);

impl Resume {
    pub fn new(keeper: Arc<dyn UploadKeeper>) -> Self {
        Self(keeper)
    }

    pub(crate) fn keeper(&self) -> &dyn UploadKeeper {
        self.0.as_ref()
    }
}

impl std::fmt::Debug for Resume {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Resume")
    }
}

impl Content {
    pub fn len(&self) -> u64 {
        match self {
            Content::Bytes(b) => b.len() as u64,
            Content::File { size, .. } => *size,
            Content::Source(s) => s.size,
        }
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// Where this content's upload session is kept, if the content has one.
    pub(crate) fn resume(&self) -> Option<&Resume> {
        match self {
            Content::Bytes(_) => None,
            Content::File { resume, .. } => resume.as_ref(),
            Content::Source(s) => s.resume.as_ref(),
        }
    }

    /// The lowercase hex MD5 of the whole content, read in pieces. Tells nobody how far it
    /// went ([`Sent`], the progress); a game file's X ends it ([`SyncError::Cancelled`]).
    pub(crate) async fn md5(&self) -> Result<String, SyncError> {
        use md5::{Digest, Md5};
        use tokio::io::AsyncReadExt;
        match self {
            Content::Bytes(b) => Ok(md5_hex(b)),
            Content::File { path, .. } => {
                let local = |e: std::io::Error| SyncError::local(path, &e);
                let mut file = tokio::fs::File::open(path).await.map_err(local)?;
                let mut hasher = Md5::new();
                let mut buf = vec![0u8; 1024 * 1024];
                loop {
                    let n = file.read(&mut buf).await.map_err(local)?;
                    if n == 0 {
                        return Ok(hex(&hasher.finalize()));
                    }
                    hasher.update(&buf[..n]);
                }
            }
            Content::Source(s) => s.md5().await,
        }
    }

    /// The whole content (a small one, sent in one request).
    pub(crate) async fn read_all(&self) -> Result<Vec<u8>, SyncError> {
        match self {
            Content::Bytes(b) => Ok(b.clone()),
            Content::File { path, .. } => tokio::fs::read(path)
                .await
                .map_err(|e| SyncError::local(path, &e)),
            Content::Source(s) => s.read_all().await,
        }
    }

    /// `len` bytes from `offset` (a piece of a resumable upload), its follower told first.
    pub(crate) async fn read_range(&self, offset: u64, len: u64) -> Result<Vec<u8>, SyncError> {
        use tokio::io::{AsyncReadExt, AsyncSeekExt};
        let len = usize::try_from(len).map_err(SyncError::local_other)?;
        match self {
            Content::Bytes(b) => {
                let start = usize::try_from(offset).map_err(SyncError::local_other)?;
                b.get(start..start + len)
                    .map(<[u8]>::to_vec)
                    .ok_or_else(|| SyncError::local_other("range outside the content"))
            }
            Content::File { path, sent, .. } => {
                if let Some(sent) = sent {
                    (sent.0)(offset);
                }
                let local = |e: std::io::Error| SyncError::local(path, &e);
                let mut file = tokio::fs::File::open(path).await.map_err(local)?;
                file.seek(std::io::SeekFrom::Start(offset))
                    .await
                    .map_err(local)?;
                let mut buf = vec![0u8; len];
                file.read_exact(&mut buf).await.map_err(local)?;
                Ok(buf)
            }
            Content::Source(s) => s.read_range(offset, len).await,
        }
    }
}

/// A game file for «Carica», opened by the app: a file on the disk, or (Android) a `content://`
/// document read through its descriptor, which has no path the sync could open. The sync reads
/// it by ranges and never opens it by itself; a failure names the file as the user knows it
/// ([`SyncError::GameUnreadable`], which the interface gets as `romUnreadable`).
#[derive(Debug)]
pub struct GameSource {
    /// The open file, read through duplicates of it (they share one position: every read seeks
    /// first, and one upload reads its ranges one at a time).
    file: std::fs::File,
    /// Bytes.
    pub size: u64,
    /// The extension the file goes to Drive with, lowercase, without the dot ("" for none).
    pub ext: String,
    /// What the user calls the file: its name (a document's display name).
    pub name: String,
    /// Where it is, as the user knows it: a path, or a document's URI.
    pub place: String,
    /// The upload's X and its progress, when the user can stop it ([`GameSource::watched`]).
    watch: Option<Watch>,
    /// Where the upload's session is kept ([`GameSource::resumable`]).
    resume: Option<Resume>,
}

/// Who watches a [`GameSource`] while it goes up: the flag of its X, and the bytes Drive holds.
struct Watch {
    cancel: Arc<AtomicBool>,
    progress: Arc<dyn Fn(u64) + Send + Sync>,
}

impl std::fmt::Debug for Watch {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Watch")
            .field("cancel", &self.cancel.load(Ordering::SeqCst))
            .finish_non_exhaustive()
    }
}

impl GameSource {
    /// `file`, open for reading, of `size` bytes; `named` gives its extension.
    pub fn new(file: std::fs::File, size: u64, named: &Path, name: String, place: String) -> Self {
        let ext = named
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        Self {
            file,
            size,
            ext,
            name,
            place,
            watch: None,
            resume: None,
        }
    }

    /// This file, its upload session kept by `resume` across a restart.
    pub fn resumable(mut self, resume: Resume) -> Self {
        self.resume = Some(resume);
        self
    }

    /// This file, read for an upload the user can stop: every read first tells `progress` the
    /// bytes before the range it reads (what went to the connection: a resumable upload reads a
    /// piece only once the connection took the one before), then looks at `cancel`
    /// ([`SyncError::Cancelled`] once set, so nothing more is sent and Drive makes no file).
    pub fn watched(
        mut self,
        cancel: Arc<AtomicBool>,
        progress: Arc<dyn Fn(u64) + Send + Sync>,
    ) -> Self {
        self.watch = Some(Watch { cancel, progress });
        self
    }

    /// Before reading from `offset`: how far it went, and whether it was stopped.
    fn before_read(&self, offset: u64) -> Result<(), SyncError> {
        if let Some(w) = &self.watch {
            (w.progress)(offset);
            if w.cancel.load(Ordering::SeqCst) {
                return Err(SyncError::Cancelled);
            }
        }
        Ok(())
    }

    /// The file at `path` (a library game on the desktop, the tests).
    pub fn open(path: &Path) -> Result<Self, SyncError> {
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| path.display().to_string());
        let place = path.display().to_string();
        let fail = |e: std::io::Error| SyncError::game_unreadable(&name, &place, &e);
        let file = std::fs::File::open(path).map_err(fail)?;
        let size = file.metadata().map_err(fail)?.len();
        Ok(Self::new(file, size, path, name, place))
    }

    /// This file failed with `e`.
    fn failed(&self, e: &std::io::Error) -> SyncError {
        SyncError::game_unreadable(&self.name, &self.place, e)
    }

    /// A duplicate of the file, at `offset`.
    async fn at(&self, offset: u64) -> Result<tokio::fs::File, SyncError> {
        use tokio::io::AsyncSeekExt;
        let file = self.file.try_clone().map_err(|e| self.failed(&e))?;
        let mut file = tokio::fs::File::from_std(file);
        file.seek(std::io::SeekFrom::Start(offset))
            .await
            .map_err(|e| self.failed(&e))?;
        Ok(file)
    }

    /// The whole file (a small one, sent in one request).
    pub async fn read_all(&self) -> Result<Vec<u8>, SyncError> {
        use tokio::io::AsyncReadExt;
        self.before_read(0)?;
        let mut file = self.at(0).await?;
        let mut buf = Vec::with_capacity(usize::try_from(self.size).unwrap_or(0));
        file.read_to_end(&mut buf)
            .await
            .map_err(|e| self.failed(&e))?;
        Ok(buf)
    }

    /// The lowercase hex MD5 of the whole file, read in pieces; its X (if any) ends it.
    pub async fn md5(&self) -> Result<String, SyncError> {
        use md5::{Digest, Md5};
        use tokio::io::AsyncReadExt;
        let mut file = self.at(0).await?;
        let mut hasher = Md5::new();
        let mut buf = vec![0u8; 1024 * 1024];
        loop {
            if let Some(w) = &self.watch {
                if w.cancel.load(Ordering::SeqCst) {
                    return Err(SyncError::Cancelled);
                }
            }
            let n = file.read(&mut buf).await.map_err(|e| self.failed(&e))?;
            if n == 0 {
                return Ok(hex(&hasher.finalize()));
            }
            hasher.update(&buf[..n]);
        }
    }

    /// `len` bytes from `offset` (a chunk of a resumable upload).
    pub async fn read_range(&self, offset: u64, len: usize) -> Result<Vec<u8>, SyncError> {
        use tokio::io::AsyncReadExt;
        self.before_read(offset)?;
        let mut file = self.at(offset).await?;
        let mut buf = vec![0u8; len];
        file.read_exact(&mut buf)
            .await
            .map_err(|e| self.failed(&e))?;
        Ok(buf)
    }
}

/// The Drive space of the account (`about.storageQuota`), in bytes. TypeScript: `DriveQuota`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "DriveQuota")]
pub struct Quota {
    /// `None`: unlimited (some Workspace accounts).
    pub limit: Option<u64>,
    /// Everything the account uses (Drive, Gmail, Photos).
    pub usage: u64,
}

impl Quota {
    /// Bytes still free; `None` when unlimited.
    pub fn available(&self) -> Option<u64> {
        self.limit.map(|l| l.saturating_sub(self.usage))
    }

    /// Whether `bytes` more fit: what the interface asks before uploading a game.
    pub fn fits(&self, bytes: u64) -> bool {
        self.available().is_none_or(|a| bytes <= a)
    }
}

/// What [`DriveApi::download_to`] wrote.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Downloaded {
    /// Lowercase hex, as Drive's `md5Checksum`.
    pub md5: String,
    pub size: u64,
}

/// Who is signed in (`about.user`), for the account row.
#[derive(Clone, Debug, PartialEq, Eq, Default)]
pub struct Account {
    pub name: Option<String>,
    pub email: Option<String>,
}

/// One entry of `changes.list`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Change {
    pub file_id: String,
    /// The file is gone for the app (deleted, or no longer shared with it).
    pub removed: bool,
    pub file: Option<RemoteFile>,
}

/// A page of changes. Keep `new_start` (on the last page) for the next sync.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ChangesPage {
    pub changes: Vec<Change>,
    pub next_page: Option<String>,
    pub new_start: Option<String>,
}

/// What the sync asks of Drive. Every method may fail with [`SyncError::Offline`],
/// [`SyncError::AccessExpired`], [`SyncError::NotFound`], [`SyncError::QuotaFull`] or
/// [`SyncError::Request`]; a failed write leaves the file on Drive as it was.
pub trait DriveApi: Send + Sync {
    /// The files and folders in `parent` (not trashed), oldest first.
    fn list(&self, parent: &str)
        -> impl Future<Output = Result<Vec<RemoteFile>, SyncError>> + Send;

    /// The files and folders in any of `parents` (not trashed), oldest first over all of them,
    /// each with its `parents` (a listing of a whole tree walks it one level per call, each
    /// call asking for up to [`LIST_PARENTS_MAX`] folders at once, instead of one per folder).
    fn list_in(
        &self,
        parents: &[String],
    ) -> impl Future<Output = Result<Vec<RemoteFile>, SyncError>> + Send;

    /// The oldest child of `parent` named `name` (two devices may have created the same folder
    /// at once: the oldest is the one everybody uses).
    fn find(
        &self,
        parent: &str,
        name: &str,
    ) -> impl Future<Output = Result<Option<RemoteFile>, SyncError>> + Send;

    fn get(&self, id: &str) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// The folders anywhere in Drive (not trashed) whose `appProperties` hold `key` = `value`,
    /// oldest first: EmuDome's own folder, wherever the user moved it
    /// (`appProperties has { key='…' and value='…' }`).
    fn find_tagged(
        &self,
        key: &str,
        value: &str,
    ) -> impl Future<Output = Result<Vec<RemoteFile>, SyncError>> + Send;

    /// Gives the file or folder `id` the name `name` (`PATCH {name}`): `drive.file` covers a
    /// folder EmuDome made.
    fn rename(
        &self,
        id: &str,
        name: &str,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    fn create_folder(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// A new file in `parent`.
    fn create(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
        content: Content,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// New content for the file `id`; `props` are merged into its `appProperties`.
    fn update(
        &self,
        id: &str,
        props: &Properties,
        content: Content,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// Changes `appProperties` only: `Some` sets a key, `None` removes it.
    fn set_properties(
        &self,
        id: &str,
        props: &BTreeMap<String, Option<String>>,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// A copy of the file `id` named `name` in `parent`, made on Drive (nothing downloaded).
    fn copy(
        &self,
        id: &str,
        parent: &str,
        name: &str,
    ) -> impl Future<Output = Result<RemoteFile, SyncError>> + Send;

    /// The content of the file `id`.
    fn download(&self, id: &str) -> impl Future<Output = Result<Vec<u8>, SyncError>> + Send;

    /// The content of the file `id` streamed into the new file `to` (made, or emptied), never
    /// held whole in memory (a game of several GB); `progress` gets the bytes written so far.
    /// Returns what was written: its MD5 (to compare with Drive's) and size. The caller owns
    /// `to` (a temporary name, renamed once checked).
    fn download_to(
        &self,
        id: &str,
        to: &Path,
        progress: &(dyn Fn(u64) + Send + Sync),
    ) -> impl Future<Output = Result<Downloaded, SyncError>> + Send;

    /// Every file and folder the app can see, not trashed: with the `drive.file` scope, only
    /// the ones EmuDome made. One request per thousand, instead of one per folder.
    fn list_all(&self) -> impl Future<Output = Result<Vec<RemoteFile>, SyncError>> + Send;

    /// Moves the file `id` to Drive's trash (the user can restore it there for 30 days).
    fn trash(&self, id: &str) -> impl Future<Output = Result<(), SyncError>> + Send;

    fn quota(&self) -> impl Future<Output = Result<Quota, SyncError>> + Send;

    fn account(&self) -> impl Future<Output = Result<Account, SyncError>> + Send;

    /// The page token from which [`DriveApi::changes`] lists what changes next.
    fn changes_start(&self) -> impl Future<Output = Result<String, SyncError>> + Send;

    fn changes(&self, token: &str) -> impl Future<Output = Result<ChangesPage, SyncError>> + Send;
}

/// Where the REST client gets its access token: [`crate::auth::Auth`] in the app.
pub trait TokenSource: Send + Sync {
    fn token(&self) -> impl Future<Output = Result<Secret, SyncError>> + Send;
    /// Drive refused `refused` (401): forget it, the next [`TokenSource::token`] gets another.
    /// A source that already holds another token keeps it (a request that carried the same
    /// token may have been refused first).
    fn invalidate(&self, refused: &Secret) -> impl Future<Output = ()> + Send;
}

impl TokenSource for crate::auth::Auth {
    async fn token(&self) -> Result<Secret, SyncError> {
        self.access_token().await
    }

    async fn invalidate(&self, refused: &Secret) {
        crate::auth::Auth::invalidate(self, refused).await;
    }
}

impl<T: TokenSource> TokenSource for std::sync::Arc<T> {
    async fn token(&self) -> Result<Secret, SyncError> {
        T::token(self).await
    }

    async fn invalidate(&self, refused: &Secret) {
        T::invalidate(self, refused).await;
    }
}

/// The lowercase hex MD5 of `bytes`, as Drive's `md5Checksum`.
pub fn md5_hex(bytes: &[u8]) -> String {
    use md5::{Digest, Md5};
    hex(&Md5::digest(bytes))
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::{md5_hex, Quota};

    #[test]
    fn md5_is_drives_checksum_format() {
        assert_eq!(md5_hex(b""), "d41d8cd98f00b204e9800998ecf8427e");
        assert_eq!(md5_hex(b"abc"), "900150983cd24fb0d6963f7d28e17f72");
    }

    #[test]
    fn quota_says_what_fits() {
        let q = Quota {
            limit: Some(100),
            usage: 60,
        };
        assert_eq!(q.available(), Some(40));
        assert!(q.fits(40) && !q.fits(41));
        let over = Quota {
            limit: Some(100),
            usage: 120,
        };
        assert_eq!(over.available(), Some(0));
        let unlimited = Quota {
            limit: None,
            usage: 1 << 40,
        };
        assert!(unlimited.fits(u64::MAX));
    }
}
