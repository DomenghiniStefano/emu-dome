//! Walking the library folders: every ROM file found is identified (from the hash cache when
//! its size and modification time did not change). Runs without the library: it takes the
//! cache and gives back a [`ScanOutcome`] that [`super::Library::apply_scan`] merges, so the
//! shell can scan on a background thread without holding the library's lock.
//!
//! Android's library folders are document trees picked through the system (Trello #47): not
//! paths, so they are walked through [`Documents`] (the shell's bridge to the platform), one
//! listing per folder, each document keyed by its URI and identified from the bytes of its
//! descriptor ([`OpenedDocument`]). Same rules as a folder: unknown extensions skipped, the
//! cache by key + size + mtime, an unreadable tree reported unreachable with its games kept.

use std::collections::HashMap;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use super::identity::{self, Identity};
use super::store::{CacheEntry, HashCache};

/// What to scan.
pub struct ScanInput {
    /// `library.folders` that are paths, walked recursively.
    pub folders: Vec<PathBuf>,
    /// `library.folders` that are picked document trees (Android `content://` tree URIs),
    /// walked through the [`Documents`] given to [`scan_with_documents`].
    pub trees: Vec<String>,
    /// Single files (added by drag and drop, or with «Aggiungi dei file»), checked one by one.
    pub files: Vec<PathBuf>,
    /// Single documents (Android: files picked with «Aggiungi dei file», `content://` document
    /// URIs), checked one by one through [`Documents::entry`].
    pub documents: Vec<String>,
    pub cache: HashCache,
}

/// A game file found.
#[derive(Clone, Debug)]
pub struct Found {
    /// Its path, or its document URI (a tree's document).
    pub path: String,
    /// The library folder it is in, `None` for a single file.
    pub folder: Option<String>,
    pub size: u64,
    pub mtime: u64,
    pub identity: Identity,
}

/// What a scan saw.
pub struct ScanOutcome {
    pub found: Vec<Found>,
    /// Every folder of the input (reachable or not), trees included.
    pub folders: Vec<String>,
    /// Folders that could not be read.
    pub unreachable: Vec<String>,
    /// The cache to keep: the old one minus the files gone from reachable folders, plus the
    /// files identified now.
    pub cache: HashCache,
    /// The files with a game's extension that were not taken (#127: said to the user).
    pub skipped: Skipped,
    /// The documents the provider did not open within [`OPEN_DEADLINE`] ([`Skipped::unavailable`]):
    /// not read, so not known to be gone. A game that lives at one of them keeps its availability
    /// ([`super::Library::apply_scan`]), and its cache entry is kept as it was.
    pub unavailable: Vec<String>,
    /// The trees with a folder whose provider was still loading its listing after
    /// its [`LOADING_BUDGET`] (a cloud folder, #421): listed only in part, so their games not found
    /// keep their availability and their cache entries are kept as they were.
    pub not_ready: Vec<String>,
}

/// Files with a game's extension a scan did not take, by reason. Not cached: every scan counts
/// them again.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Skipped {
    /// Encrypted 3DS games (E10): EmuDome never adds them.
    pub encrypted: usize,
    /// Not recognised as a game of their console (a header that does not match, a file that
    /// could not be read).
    pub unrecognised: usize,
    /// Documents a cloud provider (Google Drive's) did not hand over in time: its file is not on
    /// this device yet. Opened once from the app that keeps it, the provider has it ready for the
    /// next scan.
    pub unavailable: usize,
}

impl Skipped {
    fn count(&mut self, why: &identity::NotAGame) {
        match why {
            identity::NotAGame::Encrypted => self.encrypted += 1,
            identity::NotAGame::Extension
            | identity::NotAGame::Header(_)
            | identity::NotAGame::Io(_) => self.unrecognised += 1,
        }
    }
}

/// One child of a folder of a document tree.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DocEntry {
    /// Its document URI: the game's path in the library, its cache key, how it is opened.
    pub uri: String,
    /// Its display name: the extension decides whether it is looked at, the stem its title.
    pub name: String,
    /// Bytes; 0 when the provider does not say (then never served from the cache).
    pub size: u64,
    /// Last modified, Unix ms; 0 when the provider does not say.
    pub mtime: u64,
    pub dir: bool,
}

/// A document opened for reading: `file` at its start, valid while `hold` lives.
pub struct OpenedDocument {
    pub file: File,
    pub hold: Box<dyn Send>,
}

/// Why a document could not be listed or opened: `kind` says which failure the interface tells
/// (not found, permission refused, other), `detail` is for the log only.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DocumentError {
    pub kind: std::io::ErrorKind,
    pub detail: String,
}

impl DocumentError {
    /// A failure that is not the document's own (the platform, a missing feature): kind `Other`.
    pub fn other(detail: impl Into<String>) -> Self {
        Self {
            kind: std::io::ErrorKind::Other,
            detail: detail.into(),
        }
    }
}

impl std::fmt::Display for DocumentError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.detail)
    }
}

impl std::error::Error for DocumentError {}

/// The document trees, as the platform sees them.
pub trait Documents {
    /// The children of `dir` (a folder's [`DocEntry::uri`]) in `tree`, of its root for `None`.
    /// `Err` when it cannot be listed (for the root: the tree is unreachable); `Err` of kind
    /// `WouldBlock` while the provider is still loading the listing (asked again after a pause).
    fn children(&self, tree: &str, dir: Option<&str>) -> Result<Vec<DocEntry>, DocumentError>;
    /// The pause before a listing still loading is asked again.
    fn wait(&self, pause: Duration) {
        std::thread::sleep(pause);
    }
    /// One document picked on its own (its name, size and time): `Err` when it cannot be read
    /// (gone, or its permission taken back).
    fn entry(&self, uri: &str) -> Result<DocEntry, DocumentError>;
    /// Opens the document `uri` for reading.
    fn open(&self, uri: &str) -> Result<OpenedDocument, DocumentError>;
}

/// Where no document tree exists (the desktop, the tests of plain folders).
struct NoDocuments;

impl Documents for NoDocuments {
    fn children(&self, tree: &str, _dir: Option<&str>) -> Result<Vec<DocEntry>, DocumentError> {
        Err(DocumentError::other(format!(
            "{tree}: document trees are not supported here"
        )))
    }

    fn entry(&self, uri: &str) -> Result<DocEntry, DocumentError> {
        Err(DocumentError::other(format!(
            "{uri}: documents are not supported here"
        )))
    }

    fn open(&self, uri: &str) -> Result<OpenedDocument, DocumentError> {
        Err(DocumentError::other(format!(
            "{uri}: documents are not supported here"
        )))
    }
}

/// How deep a tree is walked (a provider that lists a link to a parent folder never loops).
const MAX_TREE_DEPTH: usize = 32;

/// How long a scan (and an icon read) waits for a provider to open one document. A local folder
/// opens in milliseconds; a cloud provider (Google Drive's document provider) downloads the whole
/// file before it answers, so a big ROM, a slow link or no network would block the one scan
/// thread for good (#420). Generous enough for a small ROM over a mobile link; a game that is
/// not there by then is counted as not on this device yet ([`Skipped::unavailable`]) and tried
/// again by the next scan. Starting a game has no deadline: the user is waiting for that one.
/// A [`Documents::open`] that cannot answer in time fails with kind `TimedOut`.
pub const OPEN_DEADLINE: Duration = Duration::from_secs(20);

/// After this many documents of one tree timed out in a scan, the rest of its documents that
/// need opening are not tried: a provider that is offline would otherwise cost [`OPEN_DEADLINE`]
/// for each one.
const TIMEOUTS_PER_TREE: usize = 3;

/// The pauses before a listing the provider is still loading is asked again (Google Drive's
/// answers a folder it has not fetched yet empty or in part, and fetches it meanwhile, #421),
/// each cut to what is left of the tree's [`LOADING_BUDGET`].
const LOADING_WAITS: [Duration; 3] = [
    Duration::from_secs(1),
    Duration::from_secs(2),
    Duration::from_secs(4),
];

/// How long one tree's listings still loading are waited for, all its folders together (a deep
/// cloud tree never costs a pause per folder): once spent, a listing still loading is given up
/// ([`ScanOutcome::not_ready`]).
pub const LOADING_BUDGET: Duration = Duration::from_secs(7);

/// The children of `dir` in `tree` ([`Documents::children`]), asked again after a pause while
/// the provider is still loading them, the pauses taken from `budget` (what is left of the
/// tree's [`LOADING_BUDGET`]). `Err` of kind `WouldBlock` when still loading once it is spent.
pub fn list_when_ready(
    documents: &dyn Documents,
    tree: &str,
    dir: Option<&str>,
    budget: &mut Duration,
) -> Result<Vec<DocEntry>, DocumentError> {
    let mut waits = LOADING_WAITS.iter();
    loop {
        match documents.children(tree, dir) {
            Err(e) if e.kind == std::io::ErrorKind::WouldBlock => {
                let pause = waits.next().map_or(*budget, |w| (*w).min(*budget));
                if pause.is_zero() {
                    return Err(e);
                }
                *budget -= pause;
                documents.wait(pause);
            }
            listed => return listed,
        }
    }
}

/// Where a game's file lives, as a rank (lower is preferred) for the same game found in several
/// places: a path, or a document of the device's own storage providers, is 0; a document of any
/// other provider (a cloud one: Google Drive's) is 1, as opening it may wait for a download.
pub fn location_rank(path: &str) -> u8 {
    /// Document providers that read the device's own storage.
    const LOCAL_AUTHORITIES: [&str; 3] = [
        "com.android.externalstorage.documents",
        "com.android.providers.downloads.documents",
        "com.android.providers.media.documents",
    ];
    let Some(rest) = path.strip_prefix("content://") else {
        return 0;
    };
    // `content://[user@]authority/...`: the user id Android puts before the authority is not it.
    let authority = rest.split('/').next().unwrap_or_default();
    let authority = authority.rsplit('@').next().unwrap_or_default();
    u8::from(!LOCAL_AUTHORITIES.contains(&authority))
}

/// Walks the folders and files (no document trees: those are unreachable here).
pub fn scan(input: ScanInput, progress: &mut dyn FnMut(usize, usize, Option<&str>)) -> ScanOutcome {
    scan_with_documents(input, &NoDocuments, progress)
}

/// Walks the folders, the document trees through `documents`, the files and the single
/// documents.
/// `progress(checked, found, folder)` is called after every ROM file (`folder` the library
/// folder it was found in, `None` for a single file), and before a document is opened
/// (which may take long: the count already includes it).
pub fn scan_with_documents(
    input: ScanInput,
    documents: &dyn Documents,
    progress: &mut dyn FnMut(usize, usize, Option<&str>),
) -> ScanOutcome {
    let mut unreachable = Vec::new();
    let mut reachable = Vec::new();
    for folder in &input.folders {
        if fs::read_dir(folder).is_err() {
            unreachable.push(folder.to_string_lossy().into_owned());
        } else {
            reachable.push(folder.clone());
        }
    }
    let mut walker = Walker {
        old: input.cache,
        cache: HashCache::new(),
        found: Vec::new(),
        skipped: Skipped::default(),
        unavailable: Vec::new(),
        timeouts: HashMap::new(),
        not_ready: Vec::new(),
        budgets: HashMap::new(),
        checked: 0,
        progress,
        folder: None,
        documents,
        roots: &reachable,
    };
    for folder in &reachable {
        walker.folder = Some(folder.to_string_lossy().into_owned());
        walker.walk(folder, &folder.to_string_lossy());
    }
    let mut reachable_trees = Vec::new();
    for tree in &input.trees {
        walker.folder = Some(tree.clone());
        match walker.list(tree, None) {
            Ok(entries) => {
                let before = (walker.checked, walker.found.len());
                walker.tree(tree, entries, 0);
                log::info!(
                    "library scan: tree {tree}: {} ROM files, {} games",
                    walker.checked - before.0,
                    walker.found.len() - before.1
                );
                if !walker.not_ready.contains(tree) {
                    reachable_trees.push(tree.as_str());
                }
            }
            // Reachable, only not listed yet: its games and cache entries stay as they were.
            Err(e) if e.kind == std::io::ErrorKind::WouldBlock => {}
            Err(e) => {
                log::warn!("library scan: tree unreachable: {e}");
                unreachable.push(tree.clone());
            }
        }
    }
    walker.folder = None;
    for file in &input.files {
        walker.file(file, None);
    }
    // A single document that cannot be read is not found (its game stays, unavailable) and
    // keeps its cache entry, as an unreachable folder's games keep theirs.
    let mut reached_documents = Vec::new();
    for uri in &input.documents {
        match documents.entry(uri) {
            Ok(entry) if !entry.dir => {
                walker.document(None, entry);
                reached_documents.push(uri.as_str());
            }
            Ok(_) => log::warn!("library scan: {uri} is a folder, not a game file"),
            Err(e) => log::warn!("library scan: document unreachable: {e}"),
        }
    }
    // Cache entries of reachable folders and single files not seen now are gone; the others
    // (unreachable folders) are kept for when they come back.
    let Walker {
        old,
        mut cache,
        found,
        skipped,
        unavailable,
        not_ready,
        ..
    } = walker;
    for (path, entry) in old {
        let p = Path::new(&path);
        let checked_now = reachable.iter().any(|f| p.starts_with(f))
            || reachable_trees.iter().any(|t| in_tree(&path, t))
            || input.files.iter().any(|f| f.as_path() == p)
            || reached_documents.contains(&path.as_str());
        if !checked_now {
            cache.entry(path).or_insert(entry);
        }
    }
    ScanOutcome {
        found,
        folders: input
            .folders
            .iter()
            .map(|f| f.to_string_lossy().into_owned())
            .chain(input.trees.iter().cloned())
            .collect(),
        unreachable,
        cache,
        skipped,
        unavailable,
        not_ready,
    }
}

/// Whether the library folder `folder` (a path or a picked tree) holds the game file `path`.
/// shortcut: a tree holds only its own documents (`<tree URI>/document/<id>`): a tree picked
/// inside another lists the same file under another URI, and document ids are the provider's own,
/// so whether two trees nest is not known; upgrade if a provider-independent way to tell appears.
pub fn holds(folder: &str, path: &str) -> bool {
    if folder.starts_with("content://") {
        in_tree(path, folder)
    } else {
        Path::new(path).starts_with(folder)
    }
}

/// Whether `uri` is a document of the tree `tree`: Android spells a tree's documents
/// `<tree URI>/document/<id>`. One spelled otherwise only stays in the cache longer.
fn in_tree(uri: &str, tree: &str) -> bool {
    uri.strip_prefix(tree)
        .is_some_and(|rest| rest.starts_with("/document/"))
}

/// The modification time of a file, Unix ms (0 when the system has none).
fn mtime_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .and_then(|d| u64::try_from(d.as_millis()).ok())
        .unwrap_or_default()
}

/// The cached identity, when the file's size and modification time did not change and its title
/// was read under a rule still current for its console (else the file is read again). The display
/// rule may have changed since it was cached: it is applied again, to `name`.
fn from_cache(name: &Path, size: u64, mtime: u64, cached: Option<&CacheEntry>) -> Option<Identity> {
    let c = cached.filter(|c| {
        c.size == size
            && c.mtime == mtime
            && !identity::title_outdated(c.identity.console, c.title_rule)
    })?;
    let mut identity = c.identity.clone();
    identity.title = identity::display_title(identity.console, &identity.title, name);
    Some(identity)
}

/// The identity of the file at `path`, from `cached` when its size and modification time did
/// not change, else read from the file.
fn identify_stamped(
    path: &Path,
    size: u64,
    mtime: u64,
    cached: Option<&CacheEntry>,
) -> Result<Identity, identity::NotAGame> {
    match from_cache(path, size, mtime, cached) {
        Some(identity) => Ok(identity),
        None => identity::identify(path),
    }
}

/// The identity of one file (a game opened by its path), from the library's hash cache entry
/// for that path when the file did not change, else hashed now. Takes no lock: the caller copies
/// the cache entry out first, so hashing a large ROM never holds the library.
pub fn identify_cached(
    path: &Path,
    cached: Option<&CacheEntry>,
) -> Result<Identity, identity::NotAGame> {
    let meta = fs::metadata(path)?;
    identify_stamped(path, meta.len(), mtime_ms(&meta), cached)
}

/// [`identify_cached`] for a file already open at its start (an Android document read through
/// its descriptor): its size and modification time from the descriptor, `name` only names it.
pub fn identify_open_file(
    name: &Path,
    file: &mut File,
    cached: Option<&CacheEntry>,
) -> Result<Identity, identity::NotAGame> {
    let meta = file.metadata()?;
    match from_cache(name, meta.len(), mtime_ms(&meta), cached) {
        Some(identity) => Ok(identity),
        None => identity::identify_file(name, file),
    }
}

struct Walker<'a> {
    old: HashCache,
    cache: HashCache,
    found: Vec<Found>,
    skipped: Skipped,
    /// [`ScanOutcome::unavailable`].
    unavailable: Vec<String>,
    /// Per tree, the documents that timed out so far ([`TIMEOUTS_PER_TREE`]).
    timeouts: HashMap<String, usize>,
    /// [`ScanOutcome::not_ready`].
    not_ready: Vec<String>,
    /// Per tree, what is left of its [`LOADING_BUDGET`].
    budgets: HashMap<String, Duration>,
    checked: usize,
    progress: &'a mut dyn FnMut(usize, usize, Option<&str>),
    /// The library folder being walked (a path or a tree URI); `None` for single files.
    folder: Option<String>,
    documents: &'a dyn Documents,
    /// The reachable chosen folders: one inside another is walked as its own.
    roots: &'a [PathBuf],
}

impl Walker<'_> {
    fn walk(&mut self, dir: &Path, root: &str) {
        let entries = match fs::read_dir(dir) {
            Ok(entries) => entries,
            Err(e) => {
                log::warn!("library scan: {}: {e}", dir.display());
                return;
            }
        };
        let mut paths: Vec<(PathBuf, bool)> = entries
            .filter_map(Result::ok)
            .filter_map(|e| {
                // The entry's own type: symbolic links to folders are not followed (no loops).
                let kind = e.file_type().ok()?;
                Some((e.path(), kind.is_dir()))
            })
            .collect();
        paths.sort();
        for (path, is_dir) in paths {
            // A chosen folder inside this one is walked as its own: a game belongs to the
            // deepest chosen folder that holds it (#468).
            if is_dir && self.roots.contains(&path) {
                continue;
            }
            if is_dir {
                self.walk(&path, root);
            } else {
                self.file(&path, Some(root));
            }
        }
    }

    /// The entries of one folder of `tree`, its subfolders listed in turn.
    fn tree(&mut self, tree: &str, mut entries: Vec<DocEntry>, depth: usize) {
        entries.sort_by(|a, b| a.name.cmp(&b.name).then_with(|| a.uri.cmp(&b.uri)));
        for entry in entries {
            if !entry.dir {
                self.document(Some(tree), entry);
            } else if depth >= MAX_TREE_DEPTH {
                log::warn!("library scan: {} not walked: too deep", entry.uri);
            } else {
                match self.list(tree, Some(&entry.uri)) {
                    Ok(children) => self.tree(tree, children, depth + 1),
                    // Still loading: `list` marked the tree not ready (logged the first time).
                    Err(e) if e.kind == std::io::ErrorKind::WouldBlock => {}
                    Err(e) => log::warn!("library scan: {e}"),
                }
            }
        }
    }

    /// One folder's listing through [`list_when_ready`], on the tree's one [`LOADING_BUDGET`]
    /// for the whole scan; still loading once it is spent, the tree is not ready.
    fn list(&mut self, tree: &str, dir: Option<&str>) -> Result<Vec<DocEntry>, DocumentError> {
        let budget = self
            .budgets
            .entry(tree.to_owned())
            .or_insert(LOADING_BUDGET);
        let listed = list_when_ready(self.documents, tree, dir, budget);
        if let Err(e) = &listed {
            if e.kind == std::io::ErrorKind::WouldBlock && !self.not_ready.iter().any(|t| t == tree)
            {
                log::warn!("library scan: tree {tree} not ready, its games kept as they were: {e}");
                self.not_ready.push(tree.to_owned());
            }
        }
        listed
    }

    /// One document: of the tree `tree`, or picked on its own (`None`).
    fn document(&mut self, tree: Option<&str>, entry: DocEntry) {
        let name = Path::new(&entry.name);
        if !identity::is_rom(name) {
            return;
        }
        self.checked += 1;
        // A size the provider does not tell could match a cached 0 by chance: hashed again.
        let cached = (entry.size > 0)
            .then(|| from_cache(name, entry.size, entry.mtime, self.old.get(&entry.uri)))
            .flatten();
        let identity = match cached {
            Some(identity) => Ok(identity),
            None => match self.open_document(tree, &entry) {
                Ok(mut doc) => identity::identify_file(name, &mut doc.file),
                Err(e) if e.kind == std::io::ErrorKind::TimedOut => {
                    self.not_on_this_device(entry);
                    return;
                }
                Err(e) => Err(identity::NotAGame::Io(std::io::Error::new(
                    e.kind, e.detail,
                ))),
            },
        };
        let DocEntry {
            uri,
            name,
            size,
            mtime,
            ..
        } = entry;
        self.record(uri, tree, size, mtime, identity, &name);
    }

    /// Opens one document of the scan. Progress is sent first: an open that takes long (a cloud
    /// provider fetching the file) shows as the document being checked, not a frozen counter. A
    /// tree whose documents timed out [`TIMEOUTS_PER_TREE`] times is not asked again.
    fn open_document(
        &mut self,
        tree: Option<&str>,
        entry: &DocEntry,
    ) -> Result<OpenedDocument, DocumentError> {
        let given_up = tree
            .and_then(|t| self.timeouts.get(t))
            .is_some_and(|&n| n >= TIMEOUTS_PER_TREE);
        if given_up {
            return Err(DocumentError {
                kind: std::io::ErrorKind::TimedOut,
                detail: format!(
                    "{}: not tried, its provider did not answer in time",
                    entry.uri
                ),
            });
        }
        (self.progress)(self.checked, self.found.len(), self.folder.as_deref());
        let opened = self.documents.open(&entry.uri);
        if let (Some(tree), Err(e)) = (tree, &opened) {
            if e.kind == std::io::ErrorKind::TimedOut {
                *self.timeouts.entry(tree.to_owned()).or_default() += 1;
            }
        }
        opened
    }

    /// A document its provider did not open in time: not read, so neither a game nor known to be
    /// gone. Counted for the interface, kept as it was in the cache and the library.
    fn not_on_this_device(&mut self, entry: DocEntry) {
        log::warn!(
            "library scan: {} is not on this device yet: its provider did not open it in time",
            entry.uri
        );
        if let Some(old) = self.old.get(&entry.uri) {
            self.cache.insert(entry.uri.clone(), old.clone());
        }
        self.skipped.unavailable += 1;
        self.unavailable.push(entry.uri);
        (self.progress)(self.checked, self.found.len(), self.folder.as_deref());
    }

    fn file(&mut self, path: &Path, folder: Option<&str>) {
        if !identity::is_rom(path) {
            return;
        }
        let Ok(meta) = fs::metadata(path) else {
            return;
        };
        if !meta.is_file() {
            return;
        }
        self.checked += 1;
        let key = path.to_string_lossy().into_owned();
        let size = meta.len();
        let mtime = mtime_ms(&meta);
        let identity = identify_stamped(path, size, mtime, self.old.get(&key));
        let shown = path.display().to_string();
        self.record(key, folder, size, mtime, identity, &shown);
    }

    /// One ROM file checked: cached and found when it is a game, logged when it is not.
    fn record(
        &mut self,
        key: String,
        folder: Option<&str>,
        size: u64,
        mtime: u64,
        identity: Result<Identity, identity::NotAGame>,
        shown: &str,
    ) {
        match identity {
            Ok(identity) => {
                self.cache.insert(
                    key.clone(),
                    CacheEntry {
                        size,
                        mtime,
                        identity: identity.clone(),
                        title_rule: identity::TITLE_RULE,
                    },
                );
                self.found.push(Found {
                    path: key,
                    folder: folder.map(str::to_owned),
                    size,
                    mtime,
                    identity,
                });
            }
            Err(e) => {
                log::info!("library scan: {shown} skipped: {e}");
                self.skipped.count(&e);
            }
        }
        (self.progress)(self.checked, self.found.len(), self.folder.as_deref());
    }
}
