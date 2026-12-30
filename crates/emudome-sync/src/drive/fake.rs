//! [`DriveApi`] in memory, for the tests of the sync logic (and of the app later): files with
//! content, `appProperties`, md5, a modification clock, a quota, the changes log, and failure
//! injection (offline from the n-th call on). A failed call changes nothing, as on Drive.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use parking_lot::Mutex;

use super::rest::{MULTIPART_MAX, PIECE};
use super::{
    md5_hex, upload_target, Account, Change, ChangesPage, Content, Downloaded, DriveApi,
    PendingUpload, Properties, Quota, RemoteFile, ROOT,
};
use crate::time::now_ms;
use crate::SyncError;

/// Drive in memory. A clone is the same Drive (two devices of one account).
#[derive(Clone, Default)]
pub struct FakeDrive {
    state: Arc<Mutex<State>>,
    latency: Arc<Latency>,
}

/// A pause in every upload and how many uploads were under way at once: what a test sees of
/// requests that overlap.
#[derive(Default)]
struct Latency {
    delay_ms: AtomicU64,
    now: AtomicUsize,
    peak: AtomicUsize,
}

/// An upload under way; counted until it is dropped.
struct Busy<'a>(&'a Latency);

impl Drop for Busy<'_> {
    fn drop(&mut self) {
        self.0.now.fetch_sub(1, Ordering::SeqCst);
    }
}

#[derive(Default)]
struct State {
    files: BTreeMap<String, Entry>,
    next_id: u64,
    /// Unix ms of the next write; every write moves it on by a second.
    clock: u64,
    /// File ids in the order they changed (`changes.list`); a token is an index into it.
    log: Vec<(String, bool)>,
    /// Calls still answered before going offline; `None`: always online.
    calls_left: Option<usize>,
    /// Calls made so far (refused ones too): what a run costs in requests.
    calls: usize,
    /// The same, by the `DriveApi` method called.
    calls_by: BTreeMap<&'static str, usize>,
    /// The method whose calls hang ([`FakeDrive::hang_on`]), and how many did.
    hang_on: Option<&'static str>,
    hung: usize,
    /// The method whose calls fail with a Drive error ([`FakeDrive::fail_on`]).
    fail_on: Option<&'static str>,
    /// New content the file of this id gets just before its next `get`
    /// ([`FakeDrive::change_before_get`]).
    change_on_get: Option<(String, Vec<u8>)>,
    limit: Option<u64>,
    /// What [`DriveApi::trash`] moved to the trash, oldest first.
    trashed: Vec<RemoteFile>,
    /// The resumable upload sessions Drive holds (a big `create` whose content carries a
    /// [`super::Resume`]): session id → bytes received.
    sessions: BTreeMap<String, u64>,
    /// How many bytes the next such upload gets through before it is cut off
    /// ([`FakeDrive::interrupt_next_upload_at`]).
    interrupt_at: Option<u64>,
    /// The byte each such upload went on from: 0 for a new session, the session's bytes for a
    /// resumed one ([`FakeDrive::upload_starts`]).
    upload_starts: Vec<u64>,
}

struct Entry {
    file: RemoteFile,
    content: Vec<u8>,
    created: u64,
}

impl FakeDrive {
    pub fn new() -> Self {
        let drive = Self::default();
        drive.state.lock().clock = 1_700_000_000_000;
        drive
    }

    /// Answers `n` more calls, then every call fails with [`SyncError::Offline`]
    /// (`None`: online again).
    pub fn offline_after(&self, n: Option<usize>) {
        self.state.lock().calls_left = n;
    }

    /// Every `create` and `update` waits `delay` before it answers (`None`: no wait), so
    /// uploads started together overlap, as requests do.
    pub fn set_upload_delay(&self, delay: Option<Duration>) {
        let ms = delay.map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
        self.latency.delay_ms.store(ms, Ordering::SeqCst);
    }

    /// The most uploads (`create` / `update`) that were under way at the same moment.
    pub fn peak_uploads(&self) -> usize {
        self.latency.peak.load(Ordering::SeqCst)
    }

    /// The next big `create` whose content keeps its session ([`super::Resume`]) gets `bytes`
    /// through and then fails offline, leaving the session on Drive with those bytes: the app
    /// quitting, or the line dropping, mid-upload.
    pub fn interrupt_next_upload_at(&self, bytes: u64) {
        self.state.lock().interrupt_at = Some(bytes);
    }

    /// Where each big upload with a kept session began: 0 for a new session, the bytes the
    /// session already held for one that was resumed.
    pub fn upload_starts(&self) -> Vec<u64> {
        self.state.lock().upload_starts.clone()
    }

    /// The account's space limit in bytes (`None`: unlimited, the default).
    pub fn set_limit(&self, limit: Option<u64>) {
        self.state.lock().limit = limit;
    }

    /// The content of the file `id`.
    pub fn content(&self, id: &str) -> Option<Vec<u8>> {
        self.state.lock().files.get(id).map(|e| e.content.clone())
    }

    /// The file at `path` (names from «My Drive»), if there is one.
    pub fn at(&self, path: &[&str]) -> Option<RemoteFile> {
        let state = self.state.lock();
        let mut parent = ROOT.to_owned();
        let mut found = None;
        for name in path {
            let next = state.child(&parent, name)?;
            parent = next.file.id.clone();
            found = Some(next.file.clone());
        }
        found
    }

    /// Every file and folder, as `(path, file)`, paths `/`-joined from «My Drive».
    pub fn tree(&self) -> Vec<(String, RemoteFile)> {
        let state = self.state.lock();
        let mut out: Vec<(String, RemoteFile)> = state
            .files
            .values()
            .map(|e| (state.path_of(&e.file), e.file.clone()))
            .collect();
        out.sort_by(|a, b| a.0.cmp(&b.0));
        out
    }

    /// Changes a file as another program would (the user on drive.google.com): new content,
    /// same id.
    pub fn overwrite(&self, id: &str, content: &[u8]) {
        let mut state = self.state.lock();
        let now = state.tick();
        if let Some(e) = state.files.get_mut(id) {
            e.content = content.to_vec();
            e.file.md5 = Some(md5_hex(content));
            e.file.size = Some(content.len() as u64);
            e.file.modified = now;
        }
        state.log.push((id.to_owned(), false));
    }

    /// Another device's write landing right before the next `get` of `id`: between a plan and
    /// its upload.
    pub fn change_before_get(&self, id: &str, content: &[u8]) {
        self.state.lock().change_on_get = Some((id.to_owned(), content.to_vec()));
    }

    /// Damages what a download of `id` gives: new bytes, the listed checksum unchanged.
    pub fn corrupt(&self, id: &str, content: &[u8]) {
        if let Some(e) = self.state.lock().files.get_mut(id) {
            e.content = content.to_vec();
        }
    }

    /// How many calls were made so far (each one request on the real Drive, a listing's pages
    /// aside).
    pub fn calls(&self) -> usize {
        self.state.lock().calls
    }

    /// How many calls of the `DriveApi` method `method` (`"list_all"`, `"download"`…) were made.
    pub fn calls_of(&self, method: &str) -> usize {
        self.state.lock().calls_by.get(method).copied().unwrap_or(0)
    }

    /// The files moved to the trash, oldest first.
    pub fn trashed(&self) -> Vec<RemoteFile> {
        self.state.lock().trashed.clone()
    }

    /// Moves a file or folder into `parent` as the user would on drive.google.com (same id, same
    /// `appProperties`).
    pub fn move_to(&self, id: &str, parent: &str) {
        let mut state = self.state.lock();
        if let Some(e) = state.files.get_mut(id) {
            e.file.parents = vec![parent.to_owned()];
        }
        state.log.push((id.to_owned(), false));
    }

    /// Renames a file or folder as the user would on drive.google.com.
    pub fn rename_as_user(&self, id: &str, name: &str) {
        let mut state = self.state.lock();
        if let Some(e) = state.files.get_mut(id) {
            e.file.name = name.to_owned();
        }
        state.log.push((id.to_owned(), false));
    }

    /// Moves a file to the trash as the user would: gone for the app, as [`DriveApi::trash`].
    pub fn trash_as_user(&self, id: &str) {
        let mut state = self.state.lock();
        if let Some(entry) = state.files.remove(id) {
            state.trashed.push(entry.file);
        }
        state.log.push((id.to_owned(), true));
    }

    /// Removes a file as another program would.
    pub fn remove(&self, id: &str) {
        let mut state = self.state.lock();
        state.files.remove(id);
        state.log.push((id.to_owned(), true));
    }

    /// Every call of `method` from now on hangs, never answering (a request on a connection
    /// that died); `None`: none does. Calls already hanging stay so.
    pub fn hang_on(&self, method: Option<&'static str>) {
        self.state.lock().hang_on = method;
    }

    /// Every call of `method` from now on fails with a Drive error (the rest of the Drive
    /// answers as usual); `None`: none does.
    pub fn fail_on(&self, method: Option<&'static str>) {
        self.state.lock().fail_on = method;
    }

    /// How many calls are hanging, or hung until they were dropped.
    pub fn hung(&self) -> usize {
        self.state.lock().hung
    }

    /// One call of `method`: hangs as [`FakeDrive::hang_on`] says, else as [`FakeDrive::call`].
    async fn enter(
        &self,
        method: &'static str,
    ) -> Result<parking_lot::MutexGuard<'_, State>, SyncError> {
        let hang = {
            let mut state = self.state.lock();
            let hang = state.hang_on == Some(method);
            if hang {
                state.hung += 1;
            }
            hang
        };
        if hang {
            std::future::pending::<()>().await;
        }
        self.call(method)
    }

    /// One call of `method`: refused once offline.
    fn call(&self, method: &'static str) -> Result<parking_lot::MutexGuard<'_, State>, SyncError> {
        let mut state = self.state.lock();
        state.calls += 1;
        *state.calls_by.entry(method).or_default() += 1;
        if state.fail_on == Some(method) {
            return Err(SyncError::Request(format!("fake: {method} failed")));
        }
        match state.calls_left {
            Some(0) => Err(SyncError::Offline("fake: offline".into())),
            Some(n) => {
                state.calls_left = Some(n - 1);
                Ok(state)
            }
            None => Ok(state),
        }
    }
}

impl State {
    fn tick(&mut self) -> u64 {
        self.clock += 1000;
        self.clock
    }

    fn child(&self, parent: &str, name: &str) -> Option<&Entry> {
        self.children(parent)
            .into_iter()
            .find(|e| e.file.name == name)
    }

    /// Oldest first, as the REST client asks Drive.
    fn children(&self, parent: &str) -> Vec<&Entry> {
        let mut out: Vec<&Entry> = self
            .files
            .values()
            .filter(|e| e.file.parents.iter().any(|p| p == parent))
            .collect();
        out.sort_by_key(|e| (e.created, e.file.id.clone()));
        out
    }

    fn path_of(&self, file: &RemoteFile) -> String {
        let mut names = vec![file.name.clone()];
        let mut parent = file.parents.first().cloned();
        while let Some(p) = parent {
            match self.files.get(&p) {
                Some(e) => {
                    names.push(e.file.name.clone());
                    parent = e.file.parents.first().cloned();
                }
                None => break,
            }
        }
        names.reverse();
        names.join("/")
    }

    fn usage(&self) -> u64 {
        self.files.values().map(|e| e.content.len() as u64).sum()
    }

    fn check_room(&self, adding: u64, replacing: u64) -> Result<(), SyncError> {
        let Some(limit) = self.limit else {
            return Ok(());
        };
        let after = self.usage() - replacing + adding;
        if after > limit {
            return Err(SyncError::QuotaFull {
                needed: adding,
                available: limit.saturating_sub(self.usage()),
            });
        }
        Ok(())
    }

    fn parent_exists(&self, parent: &str) -> Result<(), SyncError> {
        if parent == ROOT || self.files.get(parent).is_some_and(|e| e.file.folder) {
            Ok(())
        } else {
            Err(SyncError::NotFound(format!("folder {parent}")))
        }
    }

    fn insert(&mut self, mut file: RemoteFile, content: Vec<u8>) -> RemoteFile {
        self.next_id += 1;
        file.id = format!("id{}", self.next_id);
        file.modified = self.tick();
        if !file.folder {
            file.md5 = Some(md5_hex(&content));
            file.size = Some(content.len() as u64);
        }
        let created = file.modified;
        self.log.push((file.id.clone(), false));
        self.files.insert(
            file.id.clone(),
            Entry {
                file: file.clone(),
                content,
                created,
            },
        );
        file
    }

    fn entry_mut(&mut self, id: &str) -> Result<&mut Entry, SyncError> {
        self.files
            .get_mut(id)
            .ok_or_else(|| SyncError::NotFound(format!("file {id}")))
    }
}

impl FakeDrive {
    /// The session a big upload goes on in: the one the keeper holds for `target` when it is for
    /// this very content and Drive still has it, else a new one (kept before any byte is sent).
    /// Records where the upload began, and cuts it off when an interruption is set.
    async fn session_of(
        &self,
        resume: &super::Resume,
        target: &str,
        content: &Content,
    ) -> Result<String, SyncError> {
        let size = content.len();
        let md5 = content.md5().await?;
        let held = resume
            .keeper()
            .recall(target)
            .filter(|p| p.size == size && p.md5 == md5);
        let mut state = self.state.lock();
        let session = match held.filter(|p| state.sessions.contains_key(&p.session)) {
            Some(p) => p.session,
            None => {
                state.next_id += 1;
                let id = format!("fake-session-{}", state.next_id);
                state.sessions.insert(id.clone(), 0);
                resume.keeper().keep(
                    target,
                    &PendingUpload {
                        session: id.clone(),
                        size,
                        md5,
                        metadata: String::new(),
                        opened: now_ms(),
                    },
                );
                id
            }
        };
        let from = state.sessions.get(&session).copied().unwrap_or(0);
        state.upload_starts.push(from);
        if let Some(at) = state.interrupt_at.take() {
            state.sessions.insert(session, at.max(from).min(size));
            return Err(SyncError::Offline("fake: upload interrupted".into()));
        }
        Ok(session)
    }

    /// Counts an upload as under way and waits the configured delay.
    async fn upload_started(&self) -> Busy<'_> {
        let now = self.latency.now.fetch_add(1, Ordering::SeqCst) + 1;
        self.latency.peak.fetch_max(now, Ordering::SeqCst);
        let busy = Busy(&self.latency);
        let ms = self.latency.delay_ms.load(Ordering::SeqCst);
        if ms > 0 {
            tokio::time::sleep(Duration::from_millis(ms)).await;
        }
        busy
    }
}

/// The bytes of an upload, read as the REST client reads them: whole up to the multipart limit,
/// else a [`PIECE`] at a time (each piece telling its follower, [`super::Sent`]).
async fn bytes_of(content: Content) -> Result<Vec<u8>, SyncError> {
    let size = content.len();
    if size <= MULTIPART_MAX {
        return content.read_all().await;
    }
    let mut out = Vec::with_capacity(usize::try_from(size).unwrap_or(0));
    let mut at = 0;
    while at < size {
        let n = PIECE.min(size - at);
        out.extend(content.read_range(at, n).await?);
        at += n;
    }
    Ok(out)
}

impl DriveApi for FakeDrive {
    async fn list(&self, parent: &str) -> Result<Vec<RemoteFile>, SyncError> {
        let state = self.enter("list").await?;
        Ok(state
            .children(parent)
            .into_iter()
            .map(|e| e.file.clone())
            .collect())
    }

    async fn list_in(&self, parents: &[String]) -> Result<Vec<RemoteFile>, SyncError> {
        let state = self.enter("list_in").await?;
        let mut out: Vec<&Entry> = state
            .files
            .values()
            .filter(|e| e.file.parents.iter().any(|p| parents.contains(p)))
            .collect();
        out.sort_by_key(|e| (e.created, e.file.id.clone()));
        Ok(out.into_iter().map(|e| e.file.clone()).collect())
    }

    async fn find(&self, parent: &str, name: &str) -> Result<Option<RemoteFile>, SyncError> {
        let state = self.enter("find").await?;
        Ok(state.child(parent, name).map(|e| e.file.clone()))
    }

    async fn get(&self, id: &str) -> Result<RemoteFile, SyncError> {
        let change = self
            .state
            .lock()
            .change_on_get
            .take_if(|(target, _)| target == id);
        if let Some((id, content)) = change {
            self.overwrite(&id, &content);
        }
        let state = self.enter("get").await?;
        state
            .files
            .get(id)
            .map(|e| e.file.clone())
            .ok_or_else(|| SyncError::NotFound(format!("file {id}")))
    }

    async fn find_tagged(&self, key: &str, value: &str) -> Result<Vec<RemoteFile>, SyncError> {
        let state = self.enter("find_tagged").await?;
        let mut out: Vec<&Entry> = state
            .files
            .values()
            .filter(|e| {
                e.file.folder && e.file.app_properties.get(key).map(String::as_str) == Some(value)
            })
            .collect();
        out.sort_by_key(|e| (e.created, e.file.id.clone()));
        Ok(out.into_iter().map(|e| e.file.clone()).collect())
    }

    async fn rename(&self, id: &str, name: &str) -> Result<RemoteFile, SyncError> {
        let mut state = self.enter("rename").await?;
        let now = state.tick();
        let e = state.entry_mut(id)?;
        e.file.name = name.to_owned();
        e.file.modified = now;
        let file = e.file.clone();
        state.log.push((id.to_owned(), false));
        Ok(file)
    }

    async fn create_folder(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
    ) -> Result<RemoteFile, SyncError> {
        let mut state = self.enter("create_folder").await?;
        state.parent_exists(parent)?;
        Ok(state.insert(
            RemoteFile {
                name: name.to_owned(),
                parents: vec![parent.to_owned()],
                folder: true,
                app_properties: props.clone(),
                ..RemoteFile::default()
            },
            Vec::new(),
        ))
    }

    async fn create(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        let _busy = self.upload_started().await;
        let resume = content
            .resume()
            .filter(|_| content.len() > MULTIPART_MAX)
            .cloned();
        let target = upload_target(None, Some((parent, name)));
        let session = match &resume {
            Some(resume) => Some(self.session_of(resume, &target, &content).await?),
            None => None,
        };
        let bytes = bytes_of(content).await?;
        let mut state = self.enter("create").await?;
        state.parent_exists(parent)?;
        state.check_room(bytes.len() as u64, 0)?;
        let file = state.insert(
            RemoteFile {
                name: name.to_owned(),
                parents: vec![parent.to_owned()],
                app_properties: props.clone(),
                ..RemoteFile::default()
            },
            bytes,
        );
        if let (Some(resume), Some(session)) = (&resume, session) {
            // Drive made the file: the session is spent.
            state.sessions.remove(&session);
            drop(state);
            resume.keeper().forget(&target);
        }
        Ok(file)
    }

    async fn update(
        &self,
        id: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        let _busy = self.upload_started().await;
        let bytes = bytes_of(content).await?;
        let mut state = self.enter("update").await?;
        let old = state.entry_mut(id)?.content.len() as u64;
        state.check_room(bytes.len() as u64, old)?;
        let now = state.tick();
        let e = state.entry_mut(id)?;
        e.file.md5 = Some(md5_hex(&bytes));
        e.file.size = Some(bytes.len() as u64);
        e.file.modified = now;
        e.file
            .app_properties
            .extend(props.iter().map(|(k, v)| (k.clone(), v.clone())));
        e.content = bytes;
        let file = e.file.clone();
        state.log.push((id.to_owned(), false));
        Ok(file)
    }

    async fn set_properties(
        &self,
        id: &str,
        props: &BTreeMap<String, Option<String>>,
    ) -> Result<RemoteFile, SyncError> {
        let mut state = self.enter("set_properties").await?;
        let e = state.entry_mut(id)?;
        for (k, v) in props {
            match v {
                Some(v) => {
                    e.file.app_properties.insert(k.clone(), v.clone());
                }
                None => {
                    e.file.app_properties.remove(k);
                }
            }
        }
        Ok(e.file.clone())
    }

    async fn copy(&self, id: &str, parent: &str, name: &str) -> Result<RemoteFile, SyncError> {
        let mut state = self.enter("copy").await?;
        state.parent_exists(parent)?;
        let (file, content) = {
            let e = state
                .files
                .get(id)
                .ok_or_else(|| SyncError::NotFound(format!("file {id}")))?;
            (e.file.clone(), e.content.clone())
        };
        state.check_room(content.len() as u64, 0)?;
        Ok(state.insert(
            RemoteFile {
                name: name.to_owned(),
                parents: vec![parent.to_owned()],
                app_properties: file.app_properties,
                ..RemoteFile::default()
            },
            content,
        ))
    }

    async fn download(&self, id: &str) -> Result<Vec<u8>, SyncError> {
        let state = self.enter("download").await?;
        state
            .files
            .get(id)
            .map(|e| e.content.clone())
            .ok_or_else(|| SyncError::NotFound(format!("file {id}")))
    }

    async fn download_to(
        &self,
        id: &str,
        to: &Path,
        progress: &(dyn Fn(u64) + Send + Sync),
    ) -> Result<Downloaded, SyncError> {
        let bytes = self.download(id).await?;
        tokio::fs::write(to, &bytes)
            .await
            .map_err(|e| SyncError::local(to, &e))?;
        progress(bytes.len() as u64);
        Ok(Downloaded {
            md5: md5_hex(&bytes),
            size: bytes.len() as u64,
        })
    }

    async fn list_all(&self) -> Result<Vec<RemoteFile>, SyncError> {
        let state = self.enter("list_all").await?;
        let mut out: Vec<&Entry> = state.files.values().collect();
        out.sort_by_key(|e| (e.created, e.file.id.clone()));
        Ok(out.into_iter().map(|e| e.file.clone()).collect())
    }

    async fn trash(&self, id: &str) -> Result<(), SyncError> {
        let mut state = self.enter("trash").await?;
        let entry = state
            .files
            .remove(id)
            .ok_or_else(|| SyncError::NotFound(format!("file {id}")))?;
        state.trashed.push(entry.file);
        state.log.push((id.to_owned(), true));
        Ok(())
    }

    async fn quota(&self) -> Result<Quota, SyncError> {
        let state = self.enter("quota").await?;
        Ok(Quota {
            limit: state.limit,
            usage: state.usage(),
        })
    }

    async fn account(&self) -> Result<Account, SyncError> {
        let _state = self.enter("account").await?;
        Ok(Account {
            name: Some("Fake".into()),
            email: Some("fake@example.com".into()),
        })
    }

    async fn changes_start(&self) -> Result<String, SyncError> {
        let state = self.enter("changes_start").await?;
        Ok(state.log.len().to_string())
    }

    async fn changes(&self, token: &str) -> Result<ChangesPage, SyncError> {
        let state = self.enter("changes").await?;
        let from: usize = token
            .parse()
            .map_err(|_| SyncError::Request(format!("bad page token {token:?}")))?;
        let mut changes: Vec<Change> = Vec::new();
        for (id, removed) in state.log.iter().skip(from) {
            changes.retain(|c| &c.file_id != id);
            changes.push(Change {
                file_id: id.clone(),
                removed: *removed,
                file: state.files.get(id).map(|e| e.file.clone()),
            });
        }
        Ok(ChangesPage {
            changes,
            next_page: None,
            new_start: Some(state.log.len().to_string()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::FakeDrive;
    use crate::drive::{md5_hex, Content, DriveApi, Properties, ROOT};
    use crate::SyncError;

    #[tokio::test]
    async fn behaves_like_drive_for_what_the_sync_uses() {
        let d = FakeDrive::new();
        let start = d.changes_start().await.unwrap();
        let root = d
            .create_folder(ROOT, "EmuDome", &Properties::new())
            .await
            .unwrap();
        let f = d
            .create(
                &root.id,
                "game.sav",
                &Properties::new(),
                Content::Bytes(b"one".to_vec()),
            )
            .await
            .unwrap();
        assert_eq!(f.md5.as_deref(), Some(md5_hex(b"one").as_str()));
        assert_eq!(d.find(&root.id, "game.sav").await.unwrap(), Some(f.clone()));
        assert_eq!(d.at(&["EmuDome", "game.sav"]), Some(f.clone()));
        let mut props = Properties::new();
        props.insert("device".into(), "a".into());
        let g = d
            .update(&f.id, &props, Content::Bytes(b"two".to_vec()))
            .await
            .unwrap();
        assert!(g.modified > f.modified);
        assert_eq!(g.app_properties["device"], "a");
        assert_eq!(d.download(&f.id).await.unwrap(), b"two");
        let c = d.copy(&f.id, &root.id, "game (copy).sav").await.unwrap();
        assert_eq!(d.content(&c.id).unwrap(), b"two");
        assert_eq!(d.list(&root.id).await.unwrap().len(), 2);
        assert_eq!(d.quota().await.unwrap().usage, 6);
        let page = d.changes(&start).await.unwrap();
        assert_eq!(page.changes.len(), 3, "the folder, the file, its copy");
        let page = d.changes(page.new_start.as_deref().unwrap()).await.unwrap();
        assert!(page.changes.is_empty());
        assert!(matches!(
            d.create("nope", "x", &Properties::new(), Content::Bytes(vec![]))
                .await,
            Err(SyncError::NotFound(_))
        ));
    }

    #[tokio::test]
    async fn quota_and_offline_refuse_without_changing_anything() {
        let d = FakeDrive::new();
        d.set_limit(Some(4));
        let f = d
            .create(
                ROOT,
                "a",
                &Properties::new(),
                Content::Bytes(b"abc".to_vec()),
            )
            .await
            .unwrap();
        assert_eq!(
            d.update(&f.id, &Properties::new(), Content::Bytes(b"abcde".to_vec()))
                .await
                .unwrap_err(),
            SyncError::QuotaFull {
                needed: 5,
                available: 1
            }
        );
        assert_eq!(d.content(&f.id).unwrap(), b"abc");
        d.offline_after(Some(1));
        d.get(&f.id).await.unwrap();
        assert!(matches!(d.get(&f.id).await, Err(SyncError::Offline(_))));
        d.offline_after(None);
        d.get(&f.id).await.unwrap();
    }
}
