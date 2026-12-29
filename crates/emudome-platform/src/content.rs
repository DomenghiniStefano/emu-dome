//! Games given as a `content://` document (Android's document picker, «Open with»), made
//! loadable by a core without copying them (CLAUDE.md, engineering rule 4: a 3DS game is GBs).
//!
//! The system hands a file descriptor for the document. A core wants a path, with the game's
//! extension (cores and EmuDome pick the console by it), so the path given is a symbolic link in
//! the app's private cache, named after the document (`<cache>/content/<fd>/<name>`), pointing to
//! `/proc/self/fd/<fd>`: opening it opens the same file again, as long as the descriptor stays
//! open. The descriptor and the link live as long as the game ([`crate::ContentFile`]).
//!
//! Android 17 refuses opening `/proc/self/fd/<fd>` again for some providers (Downloads: the
//! descriptor is a FUSE file the app has no path permission for). So EmuDome itself reads the
//! descriptor (a duplicate of it, [`crate::ContentFile::reader`]): identification, hashing, the
//! icon and the bytes a core is given. The link is kept for its name and extension, and as the
//! path a core that opens the game by itself (Azahar, `need_fullpath`) is given: Azahar's opens of
//! it come back to EmuDome through libretro's VFS interface and are served from the descriptor
//! (`emudome_core::vfs`, positional reads with [`crate::read_at`], Trello #321). A core that does
//! not take the VFS opens the path itself, which works only when the reopen does
//! ([`crate::ContentFile::reopenable`]); otherwise that open is refused.
//!
//! What it cannot do: a document that is not a file on the device (a pipe from a cloud
//! provider) cannot be read again from the start, so it is refused ([`crate::ContentError::NotLocal`]).
//! A picked folder (`ACTION_OPEN_DOCUMENT_TREE`, Trello #47) is listed one folder per call into
//! the system ([`crate::list_document_tree`]); its documents open like any other.
//! The pure parts are here, compiled and tested on every system; the system calls are in
//! `android.rs`.
#![cfg_attr(
    not(target_os = "android"),
    allow(dead_code, reason = "used by android.rs; tested on every system")
)]

use std::path::{Path, PathBuf};

/// Whether `given` is a `content://` URI rather than a filesystem path (the scheme is
/// case-insensitive).
pub fn is_content_uri(given: &str) -> bool {
    given
        .get(..CONTENT_SCHEME.len())
        .is_some_and(|scheme| scheme.eq_ignore_ascii_case(CONTENT_SCHEME))
}

const CONTENT_SCHEME: &str = "content://";

/// `%XX` escapes decoded (UTF-8, lossy); a malformed escape is kept as it is.
pub fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = bytes
            .get(i + 1..i + 3)
            .and_then(|h| std::str::from_utf8(h).ok())
            .and_then(|h| u8::from_str_radix(h, 16).ok());
        if let (b'%', Some(b)) = (bytes[i], hex) {
            out.push(b);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The name of a picked folder as its tree URI spells it, for when the provider cannot be asked
/// (the read permission was taken back, Trello #141): the last folder of the tree's document id
/// (`content://…/tree/primary%3ADownload%2FEmuDomeTest` is `EmuDomeTest`; an SD card's
/// `1234-5678:Games` is `Games`). `None` for a volume's root (`primary:`), and for an id that is
/// not `<volume>:<path>` (a provider whose ids are opaque, such as a cloud drive's): no name is
/// better than a made-up one.
pub fn document_tree_label(tree: &str) -> Option<String> {
    let (_, after) = tree.split_once("/tree/")?;
    let id = percent_decode(after.split('/').next().unwrap_or_default());
    let (volume, path) = id.split_once(':')?;
    let plain_volume = !volume.is_empty()
        && volume
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !plain_volume {
        return None;
    }
    path.split('/')
        .rev()
        .map(str::trim)
        .find(|segment| !segment.is_empty())
        .map(str::to_owned)
}

/// The storage volume of a picked tree of Android's device storage, when it is a removable one
/// (`content://com.android.externalstorage.documents/tree/1A2B-3C4D%3AGames` is `1A2B-3C4D`);
/// `None` for the built-in storage and for any other provider.
pub(crate) fn removable_tree_volume(tree: &str) -> Option<String> {
    let rest = tree.strip_prefix("content://com.android.externalstorage.documents/tree/")?;
    let id = percent_decode(rest.split('/').next().unwrap_or_default());
    let (volume, _) = id.split_once(':')?;
    let removable = volume.len() == 9
        && volume
            .chars()
            .enumerate()
            .all(|(i, c)| (i == 4 && c == '-') || (i != 4 && c.is_ascii_hexdigit()));
    removable.then(|| volume.to_owned())
}

/// The file name of a document as its URI spells it, for when the provider cannot be asked: the
/// last part of the document id (`content://…/document/primary%3AGames%2FPokemon%20Ruby.gba` is
/// `Pokemon Ruby.gba`). The URI's last `/document/` wins, so a tree URI names its document, not
/// its tree. `None` for an id that is not `<volume>:<path>` (opaque ids such as `msf:1234`
/// have no path) or that ends in a separator: no name is better than a made-up one.
pub fn document_name_from_uri(uri: &str) -> Option<String> {
    let (_, after) = uri.rsplit_once("/document/")?;
    let id = percent_decode(after.split('/').next().unwrap_or_default());
    let (volume, path) = id.split_once(':')?;
    let plain_volume = !volume.is_empty()
        && volume
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !plain_volume || !(path.contains('/') || path.contains('.')) {
        return None;
    }
    let name = path.rsplit('/').next()?.trim();
    (!name.is_empty()).then(|| name.to_owned())
}

/// The provider of the device's own storage and SD cards: its tree ids are `<volume>:<path>`.
const EXTERNAL_STORAGE: &str = "com.android.externalstorage.documents";
/// The Downloads provider: its root's tree id is `downloads`.
const DOWNLOADS: &str = "com.android.providers.downloads.documents";

/// Whether Android 11 and later refuse the picked folder `tree` to an app (the folder picker says
/// «Can't use this folder» and offers no way to pick it): a volume's root, the main volume's
/// `Download` folder, the Downloads provider's root, and `Android/data` / `Android/obb` with
/// what is under them (developer.android.com, «Access documents and other files from shared
/// storage»). A folder picked there before keeps working while its permission lasts; once it is
/// taken back (the app uninstalled with its data kept), the only ways are a subfolder or the
/// files picked one by one. A subfolder of `Download` is allowed.
pub fn document_tree_blocked(tree: &str) -> bool {
    let Some(rest) = tree
        .get(CONTENT_SCHEME.len()..)
        .filter(|_| is_content_uri(tree))
    else {
        return false;
    };
    let Some((authority, after)) = rest.split_once("/tree/") else {
        return false;
    };
    let id = percent_decode(after.split('/').next().unwrap_or_default());
    if authority == DOWNLOADS {
        return id == "downloads";
    }
    if authority != EXTERNAL_STORAGE {
        return false;
    }
    let Some((volume, path)) = id.split_once(':') else {
        return false;
    };
    let segments: Vec<&str> = path.split('/').filter(|s| !s.is_empty()).collect();
    match segments.as_slice() {
        [] => true,
        [download] => volume == "primary" && download.eq_ignore_ascii_case("Download"),
        [android, private, ..] => {
            android.eq_ignore_ascii_case("Android")
                && (private.eq_ignore_ascii_case("data") || private.eq_ignore_ascii_case("obb"))
        }
    }
}

/// The folder of the app's cache holding the links (removed whole at the first open of a
/// process: what a killed process left behind).
pub(crate) const LINKS_DIR: &str = "content";

/// The link's file name: the document's display name, made a single safe path component. The
/// extension is kept (the console is chosen by it); a missing or empty name gives `game`.
pub(crate) fn link_name(display: Option<&str>) -> String {
    let name: String = display
        .unwrap_or_default()
        .chars()
        .map(|c| match c {
            '/' | '\\' | '\0' => '_',
            c => c,
        })
        .collect();
    // No hidden file, never `.` or `..`.
    let name = name.trim_start_matches('.').trim();
    if name.is_empty() {
        "game".to_owned()
    } else {
        name.to_owned()
    }
}

/// The folder of one descriptor's link: one folder per descriptor, so two documents with the
/// same name never collide.
pub(crate) fn link_dir(cache: &Path, fd: i32) -> PathBuf {
    cache.join(LINKS_DIR).join(fd.to_string())
}

/// The path that opens the file of the descriptor `fd` again, in this process. Android 17 refuses
/// it for some providers' descriptors (Downloads: `Permission denied`): the descriptor itself is
/// what EmuDome reads ([`crate::ContentFile::reader`]); this path only for a core that opens the
/// game by itself, when it works ([`crate::ContentFile::reopenable`]).
pub(crate) fn fd_path(fd: i32) -> PathBuf {
    PathBuf::from(format!("/proc/self/fd/{fd}"))
}

/// `SystemBridge.openDocument`'s failure codes (its `OPEN_*` constants): the kind of failure, so
/// the interface says a file is gone rather than unreadable (Trello #146).
const OPEN_NOT_FOUND: i32 = -2;
const OPEN_PERMISSION_DENIED: i32 = -3;
const OPEN_TIMED_OUT: i32 = -4;

/// The kind of failure `SystemBridge.openDocument` answered with a negative `code`: -2 the
/// document is not there (`FileNotFoundException`), -3 the system refused it
/// (`SecurityException`: the permission was taken back), -4 the provider did not answer within
/// the deadline of `SystemBridge.openDocumentWithin` (a cloud provider still fetching the file:
/// `TimedOut`), anything else (-1) another failure.
/// The exception may be wrapped: the bridge looks through its causes (`SystemBridge.openFailure`).
pub(crate) fn open_failure(code: i32) -> std::io::ErrorKind {
    match code {
        OPEN_NOT_FOUND => std::io::ErrorKind::NotFound,
        OPEN_PERMISSION_DENIED => std::io::ErrorKind::PermissionDenied,
        OPEN_TIMED_OUT => std::io::ErrorKind::TimedOut,
        _ => std::io::ErrorKind::Other,
    }
}

/// Reads `reader` to its end, at most `limit` bytes: one byte more is
/// [`crate::PickFileError::TooLarge`] (what was read is dropped), so a file larger than said, or
/// whose size the provider does not tell, is never read whole into memory.
pub(crate) fn read_at_most(
    reader: impl std::io::Read,
    limit: u64,
) -> Result<Vec<u8>, crate::PickFileError> {
    use std::io::Read;
    let mut bytes = Vec::new();
    reader
        .take(limit.saturating_add(1))
        .read_to_end(&mut bytes)
        .map_err(|e| crate::PickFileError::Unreadable {
            kind: e.kind(),
            detail: e.to_string(),
        })?;
    if bytes.len() as u64 > limit {
        return Err(crate::PickFileError::TooLarge {
            size: bytes.len() as u64,
        });
    }
    Ok(bytes)
}

/// Fields per child in `SystemBridge.listTree`'s answer: URI, name, size, mtime, kind.
const TREE_FIELDS: usize = 5;

/// `SystemBridge.listTree`'s flattened answer as entries. A size or time that is not a number
/// gives 0 (unknown); a trailing incomplete child is dropped.
pub(crate) fn parse_tree_children(fields: &[String]) -> Vec<crate::TreeEntry> {
    fields
        .as_chunks::<TREE_FIELDS>()
        .0
        .iter()
        .map(|[uri, name, size, mtime, kind]| crate::TreeEntry {
            uri: uri.clone(),
            name: name.clone(),
            size: size.parse().unwrap_or_default(),
            mtime: mtime.parse().unwrap_or_default(),
            dir: kind == "d",
        })
        .collect()
}

/// `SystemBridge.listTree`'s answer: its children, or `None` while the provider is still
/// loading the listing (its first string "loading").
pub(crate) fn parse_tree_listing(fields: &[String]) -> Option<Vec<crate::TreeEntry>> {
    match fields.split_first() {
        Some((status, _)) if status == "loading" => None,
        Some((_, children)) => Some(parse_tree_children(children)),
        None => Some(Vec::new()),
    }
}

/// `SystemBridge.nativeDocumentsPicked`'s flattened answer, URI and display name of each
/// document, as picks: an empty name is none; a trailing URI without its name is dropped.
pub(crate) fn parse_picked(fields: &[String]) -> Vec<crate::PickedDocument> {
    fields
        .as_chunks::<2>()
        .0
        .iter()
        .map(|[uri, name]| crate::PickedDocument {
            uri: uri.clone(),
            name: (!name.is_empty()).then(|| name.clone()),
        })
        .collect()
}

/// The intent action of «Open with» (`Intent.ACTION_VIEW`).
const ACTION_VIEW: &str = "android.intent.action.VIEW";

/// The game an intent hands over, from `SystemBridge.intentFields`' three strings (the action,
/// the `game` extra, the data URI; empty when the intent has none): the `game` extra when there
/// is one (`adb shell am start ... --es game`), else the document of an `ACTION_VIEW`. Any other
/// intent (the launcher's `MAIN`, a notification's) hands over no game. One rule for the intent
/// the app starts with ([`crate::startup_game`]) and the one a running app receives
/// (`emu://open-game`).
pub(crate) fn parse_launch_intent(fields: &[String]) -> Option<String> {
    let [action, game, data] = fields else {
        return None;
    };
    if !game.is_empty() {
        return Some(game.clone());
    }
    (action == ACTION_VIEW && !data.is_empty()).then(|| data.clone())
}

#[cfg(test)]
mod tests {
    use super::{
        document_name_from_uri, document_tree_blocked, document_tree_label, fd_path,
        is_content_uri, link_dir, link_name, open_failure, parse_launch_intent, parse_picked,
        parse_tree_children, parse_tree_listing, percent_decode, read_at_most,
    };
    use crate::PickFileError;
    use std::io::ErrorKind;
    use std::path::Path;

    #[test]
    fn a_picked_image_is_read_up_to_its_limit_and_no_further() {
        let data = vec![7u8; 100];
        assert_eq!(read_at_most(&data[..], 100), Ok(data.clone()));
        assert_eq!(read_at_most(&data[..], 1000), Ok(data.clone()));
        // One byte over: refused, after reading only the limit and one more.
        assert_eq!(
            read_at_most(&data[..], 99),
            Err(PickFileError::TooLarge { size: 100 })
        );
        assert_eq!(
            read_at_most(std::io::repeat(1), 16),
            Err(PickFileError::TooLarge { size: 17 })
        );
    }

    #[test]
    fn a_document_is_named_by_the_last_part_of_its_id() {
        let ext = "content://com.android.externalstorage.documents";
        assert_eq!(
            document_name_from_uri(&format!(
                "{ext}/document/primary%3AGames%2FPokemon%20Ruby.gba"
            ))
            .as_deref(),
            Some("Pokemon Ruby.gba")
        );
        // A tree URI names its document, not its tree.
        assert_eq!(
            document_name_from_uri(&format!(
                "{ext}/tree/primary%3AGames/document/primary%3AGames%2FGBA%2FZelda%20%C3%A0.gba"
            ))
            .as_deref(),
            Some("Zelda à.gba")
        );
        // A file at a volume's root.
        assert_eq!(
            document_name_from_uri(&format!("{ext}/document/1234-5678%3Agame.nds")).as_deref(),
            Some("game.nds")
        );
        // Opaque ids, a tree alone, a trailing separator, a plain path: no name.
        assert_eq!(
            document_name_from_uri("content://media/external/document/msf%3A1234"),
            None
        );
        assert_eq!(
            document_name_from_uri(&format!("{ext}/tree/primary%3AGames")),
            None
        );
        assert_eq!(
            document_name_from_uri(&format!("{ext}/document/primary%3AGames%2F")),
            None
        );
        assert_eq!(document_name_from_uri("C:\\Games\\a.gba"), None);
    }

    #[test]
    fn a_tree_is_named_by_the_last_folder_of_its_id() {
        let ext = "content://com.android.externalstorage.documents/tree/";
        let label = |id: &str| document_tree_label(&format!("{ext}{id}"));
        assert_eq!(
            label("primary%3ADownload%2FEmuDomeTest").as_deref(),
            Some("EmuDomeTest")
        );
        assert_eq!(label("primary%3AROMs").as_deref(), Some("ROMs"));
        // Nested, with a trailing slash and spaces / non-ASCII letters escaped.
        assert_eq!(
            label("primary%3AGames%2FNintendo%20DS%2FGiochi%20%C3%A0%2F").as_deref(),
            Some("Giochi à")
        );
        // An SD card's volume id.
        assert_eq!(label("1234-5678%3AGames").as_deref(), Some("Games"));
        // A colon left unescaped reads the same (a slash cannot be: it ends the id).
        assert_eq!(label("primary:Roms").as_deref(), Some("Roms"));
        // A tree URI that names a document inside it: the tree's id counts.
        assert_eq!(
            label("primary%3AROMs/document/primary%3AROMs%2Fsub").as_deref(),
            Some("ROMs")
        );
        // The Downloads provider's raw paths.
        assert_eq!(
            document_tree_label(
                "content://com.android.providers.downloads.documents/tree/\
                 raw%3A%2Fstorage%2Femulated%2F0%2FDownload%2FGBA"
            )
            .as_deref(),
            Some("GBA")
        );
        // A volume's root, an empty id, an opaque id, no tree at all: no name.
        assert_eq!(label("primary%3A"), None);
        assert_eq!(label("primary%3A%2F"), None);
        assert_eq!(label(""), None);
        assert_eq!(label("downloads"), None);
        assert_eq!(label("acc%3D1%3Bdoc%3Dencoded%3Dabc%3Adef"), None);
        assert_eq!(label("%3AGames"), None);
        assert_eq!(
            document_tree_label("content://x/document/primary%3AA"),
            None
        );
        assert_eq!(document_tree_label(""), None);
    }

    #[test]
    fn percent_escapes_are_decoded() {
        assert_eq!(percent_decode("a%20b%2Fc"), "a b/c");
        assert_eq!(percent_decode("%C3%A8"), "è");
        // A malformed escape is kept as it is.
        assert_eq!(percent_decode("50%"), "50%");
        assert_eq!(percent_decode("a%2"), "a%2");
        assert_eq!(percent_decode("%zz"), "%zz");
        assert_eq!(percent_decode(""), "");
    }

    #[test]
    fn an_open_failure_code_gives_its_kind() {
        assert_eq!(open_failure(-2), ErrorKind::NotFound);
        assert_eq!(open_failure(-3), ErrorKind::PermissionDenied);
        assert_eq!(open_failure(-4), ErrorKind::TimedOut);
        assert_eq!(open_failure(-1), ErrorKind::Other);
        // A code this build does not know (a newer bridge) is another failure.
        assert_eq!(open_failure(-9), ErrorKind::Other);
        assert_eq!(open_failure(i32::MIN), ErrorKind::Other);
    }

    #[test]
    fn a_content_uri_is_told_from_a_path() {
        assert!(is_content_uri(
            "content://com.android.externalstorage.documents/document/primary%3AROMs%2Fgame.gba"
        ));
        assert!(is_content_uri("CONTENT://media/external/file/12"));
        assert!(!is_content_uri("/storage/emulated/0/ROMs/game.gba"));
        assert!(!is_content_uri("C:\\ROMs\\content.gba"));
        assert!(!is_content_uri("file:///sdcard/game.gba"));
        assert!(!is_content_uri("content:/"));
        assert!(!is_content_uri(""));
    }

    #[test]
    fn the_link_keeps_the_name_and_extension_as_one_safe_component() {
        assert_eq!(
            link_name(Some("Pokemon Clone (Rev 1).gba")),
            "Pokemon Clone (Rev 1).gba"
        );
        assert_eq!(link_name(Some("a/b\\c\0d.nds")), "a_b_c_d.nds");
        assert_eq!(link_name(Some("../up.3ds")), "_up.3ds");
        assert_eq!(link_name(Some(".hidden.gb")), "hidden.gb");
        assert_eq!(link_name(Some("..")), "game");
        assert_eq!(link_name(Some("   ")), "game");
        assert_eq!(link_name(Some("")), "game");
        assert_eq!(link_name(None), "game");
    }

    #[test]
    fn a_tree_listing_becomes_entries() {
        let fields: Vec<String> = [
            "content://t/tree/a/document/a%2Fx.gba",
            "x.gba",
            "1048576",
            "1700000000000",
            "f",
            "content://t/tree/a/document/a%2Fsub",
            "sub",
            "0",
            "junk",
            "d",
            "content://t/tree/a/document/a%2Fcut",
        ]
        .iter()
        .map(|s| (*s).to_owned())
        .collect();
        let entries = parse_tree_children(&fields);
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].uri, "content://t/tree/a/document/a%2Fx.gba");
        assert_eq!(entries[0].name, "x.gba");
        assert_eq!(
            (entries[0].size, entries[0].mtime),
            (1_048_576, 1_700_000_000_000)
        );
        assert!(!entries[0].dir);
        assert_eq!((entries[1].name.as_str(), entries[1].mtime), ("sub", 0));
        assert!(entries[1].dir);
        assert!(parse_tree_children(&[]).is_empty());
    }

    #[test]
    fn a_listing_still_loading_is_not_taken_as_the_folders_children() {
        let fields = |f: &[&str]| f.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>();
        let child = ["content://t/tree/a/document/x", "x.gba", "1", "0", "f"];
        assert_eq!(parse_tree_listing(&fields(&["loading"])), None);
        assert_eq!(
            parse_tree_listing(&fields(&[&["loading"], &child[..]].concat())),
            None
        );
        let ready = parse_tree_listing(&fields(&[&["ready"], &child[..]].concat())).unwrap();
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0].name, "x.gba");
        assert_eq!(parse_tree_listing(&fields(&["ready"])), Some(Vec::new()));
    }

    #[test]
    fn each_descriptor_has_its_own_folder_and_proc_path() {
        let cache = Path::new("/data/user/0/app/cache");
        assert_eq!(
            link_dir(cache, 42),
            Path::new("/data/user/0/app/cache/content/42")
        );
        assert_ne!(link_dir(cache, 42), link_dir(cache, 43));
        assert_eq!(fd_path(7), Path::new("/proc/self/fd/7"));
    }

    #[test]
    fn the_folders_android_refuses_to_an_app_are_told_apart() {
        let ext = "content://com.android.externalstorage.documents/tree/";
        for blocked in [
            "primary%3A",
            "primary%3ADownload",
            "primary%3Adownload%2F",
            "1234-5678%3A",
            "primary%3AAndroid%2Fdata",
            "primary%3AAndroid%2Fobb%2Fsome.game",
        ] {
            assert!(
                document_tree_blocked(&format!("{ext}{blocked}")),
                "{blocked}"
            );
        }
        assert!(document_tree_blocked(
            "content://com.android.providers.downloads.documents/tree/downloads"
        ));
        for allowed in [
            "primary%3ADownload%2FGiochi",
            "primary%3AGames",
            "primary%3AAndroid",
            "primary%3AAndroid%2Fmedia",
            "1234-5678%3ADownload",
        ] {
            assert!(
                !document_tree_blocked(&format!("{ext}{allowed}")),
                "{allowed}"
            );
        }
        // A subfolder picked through the Downloads provider, another app's folder, not a tree.
        assert!(!document_tree_blocked(
            "content://com.android.providers.downloads.documents/tree/raw%3A%2Fstorage%2Femulated%2F0%2FDownload%2FGiochi"
        ));
        assert!(!document_tree_blocked(
            "content://com.google.android.apps.docs.storage/tree/acc%3D1%3Bdoc%3Dabc"
        ));
        assert!(!document_tree_blocked(
            "content://com.android.externalstorage.documents/document/primary%3ADownload"
        ));
        assert!(!document_tree_blocked("C:/Games/Download"));
    }

    #[test]
    fn picked_documents_come_as_uri_and_name_pairs() {
        let fields: Vec<String> = [
            "content://a/1",
            "A.gba",
            "content://a/2",
            "",
            "content://a/3",
        ]
        .map(str::to_owned)
        .to_vec();
        let picked = parse_picked(&fields);
        assert_eq!(picked.len(), 2, "the URI without its name is dropped");
        assert_eq!(picked[0].uri, "content://a/1");
        assert_eq!(picked[0].name.as_deref(), Some("A.gba"));
        assert_eq!(picked[1].uri, "content://a/2");
        assert_eq!(picked[1].name, None);
        assert!(parse_picked(&[]).is_empty());
    }

    #[test]
    fn an_intent_hands_over_its_game_extra_else_the_document_it_views() {
        let fields =
            |action: &str, game: &str, data: &str| [action, game, data].map(str::to_owned).to_vec();
        let view = "android.intent.action.VIEW";
        let main = "android.intent.action.MAIN";
        let doc = "content://media/external/file/42";
        // «Open with»: the document.
        assert_eq!(
            parse_launch_intent(&fields(view, "", doc)),
            Some(doc.to_owned())
        );
        // adb's `--es game`: the extra, which wins over a document.
        assert_eq!(
            parse_launch_intent(&fields(main, "/sdcard/a.gba", "")),
            Some("/sdcard/a.gba".to_owned())
        );
        assert_eq!(
            parse_launch_intent(&fields(view, "/sdcard/a.gba", doc)),
            Some("/sdcard/a.gba".to_owned())
        );
        // No game: the launcher's tap, a view with no data, an action that is not a view.
        assert_eq!(parse_launch_intent(&fields(main, "", "")), None);
        assert_eq!(parse_launch_intent(&fields(view, "", "")), None);
        assert_eq!(
            parse_launch_intent(&fields("android.intent.action.SEND", "", doc)),
            None
        );
        // A malformed answer (not the three fields) hands over nothing.
        assert_eq!(parse_launch_intent(&[]), None);
        assert_eq!(
            parse_launch_intent(&[view.to_owned(), doc.to_owned()]),
            None
        );
    }
}
