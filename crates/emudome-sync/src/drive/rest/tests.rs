//! The request shapes of [`super::RestDrive`] against a local scripted server.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use parking_lot::Mutex;
use serde_json::json;

use super::{RestDrive, StaticToken, CHUNK_UNIT, PIECE};
use crate::drive::{
    md5_hex, Content, DriveApi, GameSource, PendingUpload, Properties, Resume, TokenSource,
    UploadKeeper,
};
use crate::oauth::Secret;
use crate::test_http::{MockServer, Pace, Recorded, Reply, TestDir};
use crate::SyncError;

/// The answer window of a test in which some answers do come: wide, so an answer the local
/// server gives at once still fits on a machine loaded by parallel builds and tests (300 ms
/// did not). What these tests prove is what happens after a window, not its length.
const WINDOW: Duration = Duration::from_secs(2);

/// How long a silent connection holds its answer: past the end of any test.
const SILENT: Duration = Duration::from_secs(3600);

/// The bound on waiting for something that happens at once on an idle machine.
const PATIENCE: Duration = Duration::from_secs(30);

fn drive(server: &MockServer) -> RestDrive<StaticToken> {
    let mut d = RestDrive::with_base(
        crate::http::client().unwrap(),
        crate::http::upload_client().unwrap(),
        StaticToken(Secret::new("tok".into())),
        &server.url("/drive/v3"),
        &server.url("/upload/drive/v3"),
    );
    d.chunk = CHUNK_UNIT;
    d.multipart_max = CHUNK_UNIT;
    d.retry_pause = Duration::from_millis(1);
    d
}

fn file_json(id: &str, name: &str, md5: &str, size: u64) -> serde_json::Value {
    json!({ "id": id, "name": name, "parents": ["p"], "mimeType": "application/octet-stream",
            "md5Checksum": md5, "size": size.to_string(),
            "modifiedTime": "2026-11-21T10:00:00.000Z", "appProperties": { "game": "gba:1a" } })
}

#[tokio::test]
async fn list_pages_through_and_reads_every_field() {
    let server = MockServer::start(|r| match r.query_value("pageToken").as_deref() {
        None => Reply::json(
            200,
            json!({ "nextPageToken": "p2", "files": [file_json("f1", "game.sav", "ABCDEF", 131072)] }),
        ),
        Some("p2") => Reply::json(
            200,
            json!({ "files": [{ "id": "d1", "name": "gba",
                                "mimeType": "application/vnd.google-apps.folder" }] }),
        ),
        Some(_) => Reply::bytes(400, b""),
    })
    .await;
    let files = drive(&server).list("parent'1").await.unwrap();
    assert_eq!(files.len(), 2);
    let f = &files[0];
    assert_eq!(f.id, "f1");
    assert_eq!(f.md5.as_deref(), Some("abcdef"));
    assert_eq!(f.size, Some(131_072));
    assert_eq!(f.modified, 1_795_255_200_000);
    assert_eq!(f.app_properties["game"], "gba:1a");
    assert!(!f.folder && files[1].folder);
    let reqs = server.requests();
    assert_eq!(reqs[0].path(), "/drive/v3/files");
    assert_eq!(reqs[0].header("authorization"), Some("Bearer tok"));
    assert_eq!(
        reqs[0].query_value("q").as_deref(),
        Some(r"'parent\'1' in parents and trashed = false")
    );
    assert_eq!(
        reqs[0].query_value("orderBy").as_deref(),
        Some("createdTime")
    );
    assert_eq!(reqs[1].query_value("pageToken").as_deref(), Some("p2"));
}

#[tokio::test]
async fn list_in_asks_for_several_folders_in_one_query_and_reads_their_parents() {
    let server = MockServer::start(|_| {
        Reply::json(
            200,
            json!({ "files": [file_json("f1", "game.sav", "ab", 1)] }),
        )
    })
    .await;
    let parents: Vec<String> = vec!["a".into(), "b'c".into()];
    let files = drive(&server).list_in(&parents).await.unwrap();
    assert_eq!(files.len(), 1);
    assert_eq!(files[0].parents, vec!["p".to_owned()]);
    let reqs = server.requests();
    assert_eq!(reqs.len(), 1);
    assert_eq!(
        reqs[0].query_value("q").as_deref(),
        Some(r"('a' in parents or 'b\'c' in parents) and trashed = false")
    );
    assert!(reqs[0].query_value("fields").unwrap().contains("parents"));
    // No folder to ask about: no request at all.
    assert!(drive(&server).list_in(&[]).await.unwrap().is_empty());
    assert_eq!(server.requests().len(), 1);
}

#[tokio::test]
async fn a_small_file_goes_up_in_one_multipart_request() {
    let server =
        MockServer::start(|_| Reply::json(200, file_json("n1", "game.sav", "aa", 3))).await;
    let mut props = Properties::new();
    props.insert("device".into(), "dev-1".into());
    let made = drive(&server)
        .create(
            "folder-1",
            "game.sav",
            &props,
            Content::Bytes(b"abc".to_vec()),
        )
        .await
        .unwrap();
    assert_eq!(made.id, "n1");
    let r = &server.requests()[0];
    assert_eq!(r.method, "POST");
    assert_eq!(r.path(), "/upload/drive/v3/files");
    assert_eq!(r.query_value("uploadType").as_deref(), Some("multipart"));
    let ct = r.header("content-type").unwrap();
    let boundary = ct.strip_prefix("multipart/related; boundary=").unwrap();
    let body = String::from_utf8(r.body.clone()).unwrap();
    let parts: Vec<&str> = body.split(&format!("--{boundary}")).collect();
    assert_eq!(parts.len(), 4, "{body}");
    let meta = parts[1].split("\r\n\r\n").nth(1).unwrap().trim();
    let meta: serde_json::Value = serde_json::from_str(meta).unwrap();
    assert_eq!(
        meta,
        json!({ "name": "game.sav", "parents": ["folder-1"], "appProperties": { "device": "dev-1" } })
    );
    assert_eq!(parts[2].split("\r\n\r\n").nth(1).unwrap(), "abc\r\n");
    assert_eq!(parts[3], "--\r\n");

    // New content for an existing file: PATCH on its id.
    drive(&server)
        .update("n1", &Properties::new(), Content::Bytes(b"x".to_vec()))
        .await
        .unwrap();
    let r = &server.requests()[1];
    assert_eq!(r.method, "PATCH");
    assert_eq!(r.path(), "/upload/drive/v3/files/n1");
}

/// A resumable upload server keeping what it received; `fail` decides, per chunk request, to
/// answer 503 without keeping the bytes.
struct Upload {
    received: Mutex<Vec<u8>>,
    puts: AtomicUsize,
}

fn resumable_server(
    up: Arc<Upload>,
    total: usize,
    fail: impl Fn(usize) -> bool + Send + Sync + 'static,
) -> impl Fn(&Recorded) -> Reply + Send + Sync + 'static {
    move |r: &Recorded| {
        if r.query_value("uploadType").as_deref() == Some("resumable") {
            let host = r.header("host").unwrap().to_owned();
            return Reply::bytes(200, b"")
                .with_header("location", &format!("http://{host}/session/1"));
        }
        assert_eq!(r.path(), "/session/1");
        let range = r.header("content-range").unwrap().to_owned();
        let mut received = up.received.lock();
        let held = |n: usize| {
            if n == 0 {
                Reply::bytes(308, b"")
            } else {
                Reply::bytes(308, b"").with_header("range", &format!("bytes=0-{}", n - 1))
            }
        };
        if range.starts_with("bytes */") {
            return held(received.len());
        }
        let n = up.puts.fetch_add(1, Ordering::SeqCst);
        if fail(n) {
            return Reply::bytes(503, b"");
        }
        let start: usize = range[6..].split('-').next().unwrap().parse().unwrap();
        assert_eq!(
            start,
            received.len(),
            "chunks arrive in order, from where it stands"
        );
        received.extend_from_slice(&r.body);
        if received.len() == total {
            Reply::json(200, file_json("big", "auto.state", "ff", total as u64))
        } else {
            held(received.len())
        }
    }
}

#[tokio::test]
async fn a_big_file_goes_up_in_chunks_and_resumes_after_an_interruption() {
    let total = (2 * CHUNK_UNIT + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 251) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    // The second chunk is lost twice.
    let server = MockServer::start(resumable_server(up.clone(), total, |n| n == 1 || n == 2)).await;
    let dir = TestDir::new("resumable");
    dir.write("auto.state", &content);
    let made = drive(&server)
        .create(
            "folder-1",
            "auto.state",
            &Properties::new(),
            Content::File {
                path: dir.path("auto.state"),
                size: total as u64,
                sent: None,
                resume: None,
            },
        )
        .await
        .unwrap();
    assert_eq!(made.id, "big");
    assert_eq!(*up.received.lock(), content);
    let reqs = server.requests();
    let open = &reqs[0];
    assert_eq!(open.method, "POST");
    assert_eq!(
        open.header("x-upload-content-length"),
        Some(total.to_string().as_str())
    );
    assert_eq!(
        open.json(),
        json!({ "name": "auto.state", "parents": ["folder-1"], "appProperties": {} })
    );
    let statuses = reqs
        .iter()
        .filter(|r| {
            r.header("content-range")
                .is_some_and(|c| c.starts_with("bytes */"))
        })
        .count();
    assert_eq!(statuses, 2, "asked where the session stood after each loss");
    // The chunk requests carry no bearer token: the session URL is the credential.
    assert!(reqs[1..]
        .iter()
        .all(|r| r.header("authorization").is_none()));
}

#[tokio::test]
async fn a_game_file_opened_by_the_app_goes_up_in_chunks_through_its_descriptor() {
    // «Carica» on Android: the document is read through the file the app opened (no path), each
    // chunk from its own offset, a lost chunk read again.
    let total = (2 * CHUNK_UNIT + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 241) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |n| n == 1)).await;
    let dir = TestDir::new("resumable-source");
    dir.write("Kirby.gba", &content);
    let file = std::fs::File::open(dir.path("Kirby.gba")).unwrap();
    let source = GameSource::new(
        file,
        total as u64,
        std::path::Path::new("Kirby.gba"),
        "Kirby.gba".into(),
        "content://provider/document/Kirby.gba".into(),
    );
    drive(&server)
        .create(
            "folder-1",
            "Kirby.gba",
            &Properties::new(),
            Content::Source(Arc::new(source)),
        )
        .await
        .unwrap();
    assert_eq!(*up.received.lock(), content);
}

#[tokio::test]
async fn a_stopped_upload_sends_no_more_chunks_and_never_finishes_the_file() {
    // «Carica» stopped by its X after the first chunk went through: the second is never read
    // or sent, so Drive never gets the last byte and makes no file. The progress said the
    // bytes Drive held before each chunk.
    let total = (2 * CHUNK_UNIT + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 239) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |_| false)).await;
    let dir = TestDir::new("resumable-stopped");
    dir.write("Kirby.gba", &content);
    let cancel = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (stop, told) = (cancel.clone(), seen.clone());
    let source = GameSource::open(&dir.path("Kirby.gba")).unwrap().watched(
        cancel,
        Arc::new(move |done| {
            told.lock().push(done);
            if done > 0 {
                stop.store(true, Ordering::SeqCst);
            }
        }),
    );
    let e = drive(&server)
        .create(
            "folder-1",
            "Kirby.gba",
            &Properties::new(),
            Content::Source(Arc::new(source)),
        )
        .await
        .unwrap_err();
    assert_eq!(e, SyncError::Cancelled);
    assert_eq!(*seen.lock(), vec![0, CHUNK_UNIT]);
    assert_eq!(
        up.received.lock().len(),
        CHUNK_UNIT as usize,
        "one chunk only"
    );
    assert_eq!(up.puts.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_chunk_moves_the_progress_piece_by_piece() {
    // A chunk of two pieces: the progress moves as each piece goes to the connection, not once
    // a chunk (a 64 MiB chunk would otherwise hold the bar still for its whole trip).
    let total = (2 * PIECE + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 233) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |_| false)).await;
    let dir = TestDir::new("resumable-pieces");
    dir.write("Kirby.gba", &content);
    let seen = Arc::new(Mutex::new(Vec::new()));
    let told = seen.clone();
    let source = GameSource::open(&dir.path("Kirby.gba")).unwrap().watched(
        Arc::new(std::sync::atomic::AtomicBool::new(false)),
        Arc::new(move |done| told.lock().push(done)),
    );
    let mut d = drive(&server);
    d.chunk = 2 * PIECE;
    d.create(
        "folder-1",
        "Kirby.gba",
        &Properties::new(),
        Content::Source(Arc::new(source)),
    )
    .await
    .unwrap();
    assert_eq!(*up.received.lock(), content);
    assert_eq!(*seen.lock(), vec![0, PIECE, 2 * PIECE]);
    assert_eq!(up.puts.load(Ordering::SeqCst), 2, "two chunks");
}

#[tokio::test]
async fn a_saved_file_tells_its_pieces_as_they_go_and_again_after_a_lost_chunk() {
    // A save's push (#237): a file on the disk tells the bytes before each piece it reads, so
    // the push's bar moves a piece at a time; the lost second chunk is read again from where
    // Drive stands.
    let total = (2 * PIECE + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 227) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |n| n == 1)).await;
    let dir = TestDir::new("resumable-sent");
    dir.write("auto.state", &content);
    let seen = Arc::new(Mutex::new(Vec::new()));
    let told = seen.clone();
    let mut d = drive(&server);
    d.chunk = 2 * PIECE;
    d.create(
        "folder-1",
        "auto.state",
        &Properties::new(),
        Content::File {
            path: dir.path("auto.state"),
            size: total as u64,
            sent: Some(crate::drive::Sent::new(move |n| told.lock().push(n))),
            resume: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(*up.received.lock(), content);
    assert_eq!(*seen.lock(), vec![0, PIECE, 2 * PIECE, 2 * PIECE]);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_chunk_that_stops_moving_is_resumed_from_where_drive_stands() {
    // The first chunk gets no answer: after `stall` the client gives it up, asks the session
    // where it stands and sends it again. No read timeout of the client's ends a chunk.
    let total = (CHUNK_UNIT + 10) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 229) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let answer = resumable_server(up.clone(), total, |_| false);
    let hung = Arc::new(AtomicUsize::new(0));
    let first = hung.clone();
    let server = MockServer::start(move |r: &Recorded| {
        let chunk = r.path() == "/session/1"
            && r.header("content-range")
                .is_some_and(|c| !c.starts_with("bytes */"));
        if chunk && first.fetch_add(1, Ordering::SeqCst) == 0 {
            // Holds the connection past the stall, keeps nothing.
            std::thread::sleep(Duration::from_millis(600));
            return Reply::bytes(503, b"");
        }
        answer(r)
    })
    .await;
    let mut d = drive(&server);
    d.stall = Duration::from_millis(150);
    let made = d
        .create(
            "folder-1",
            "auto.state",
            &Properties::new(),
            Content::Bytes(content.clone()),
        )
        .await
        .unwrap();
    assert_eq!(made.id, "big");
    assert_eq!(*up.received.lock(), content);
    let statuses = server
        .requests()
        .iter()
        .filter(|r| {
            r.header("content-range")
                .is_some_and(|c| c.starts_with("bytes */"))
        })
        .count();
    assert_eq!(statuses, 1, "asked where the session stood after the stall");
}

#[tokio::test]
async fn an_upload_that_never_gets_through_is_offline_and_changes_nothing() {
    let total = (CHUNK_UNIT + 10) as usize;
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |_| true)).await;
    let e = drive(&server)
        .update("id", &Properties::new(), Content::Bytes(vec![1; total]))
        .await
        .unwrap_err();
    assert_eq!(e, SyncError::Offline("upload interrupted".into()));
    assert!(up.received.lock().is_empty());
}

#[tokio::test]
async fn errors_are_told_apart_and_transient_ones_retried() {
    let calls = Arc::new(AtomicUsize::new(0));
    let seen = calls.clone();
    let server = MockServer::start(move |r| {
        let err = |status: u16, reason: &str| {
            Reply::json(
                status,
                json!({ "error": { "code": status, "message": "m", "errors": [{ "reason": reason }] } }),
            )
        };
        match r.path() {
            "/drive/v3/files/gone" => err(404, "notFound"),
            "/drive/v3/files/full/copy" => err(403, "storageQuotaExceeded"),
            "/drive/v3/files/denied" => err(403, "insufficientFilePermissions"),
            "/drive/v3/files/busy" => {
                if seen.fetch_add(1, Ordering::SeqCst) < 2 {
                    err(403, "userRateLimitExceeded")
                } else {
                    Reply::json(200, file_json("busy", "x", "00", 1))
                }
            }
            _ => err(500, "backendError"),
        }
    })
    .await;
    let d = drive(&server);
    assert!(matches!(d.get("gone").await, Err(SyncError::NotFound(_))));
    assert_eq!(
        d.copy("full", "p", "n").await.unwrap_err(),
        SyncError::QuotaFull {
            needed: 0,
            available: 0
        }
    );
    assert_eq!(
        d.get("denied").await.unwrap_err(),
        SyncError::Request("HTTP 403 insufficientFilePermissions: m".into())
    );
    assert_eq!(d.get("busy").await.unwrap().id, "busy");
    assert_eq!(calls.load(Ordering::SeqCst), 3);
    assert_eq!(
        d.get("down").await.unwrap_err(),
        SyncError::Request("HTTP 500 backendError: m".into())
    );
    let tries = server
        .requests()
        .iter()
        .filter(|r| r.path() == "/drive/v3/files/down")
        .count();
    assert_eq!(tries, 5);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_request_with_no_answer_is_tried_again_at_once_on_a_new_connection() {
    // Two connections left idle in the pool, then both dead (as a phone's Wi-Fi drops them
    // silently): the request written on one gets no answer. Its retry must not take the other
    // dead one: it goes on a new connection, at once, and gets through.
    let dead_below = Arc::new(AtomicUsize::new(0));
    let dead = dead_below.clone();
    let both = Arc::new(tokio::sync::Barrier::new(2));
    let server = MockServer::start(move |r: &Recorded| {
        let ok = Reply::json(200, file_json("f", "x", "00", 1));
        if r.connection < dead.load(Ordering::SeqCst) {
            ok.after(SILENT)
        } else if r.path().ends_with("/slow") {
            // Answered only once both arrived: the two first requests open two connections.
            ok.together(both.clone())
        } else {
            ok
        }
    })
    .await;
    let mut d = drive(&server);
    d.answer = WINDOW;
    // A long pause: a retry after a timeout must not wait for it.
    d.retry_pause = Duration::from_secs(10);
    let (a, b) = tokio::join!(d.get("slow"), d.get("slow"));
    a.unwrap();
    b.unwrap();
    let opened = server
        .requests()
        .iter()
        .map(|r| r.connection)
        .max()
        .unwrap()
        + 1;
    assert_eq!(opened, 2, "two connections in the pool");
    dead_below.store(opened, Ordering::SeqCst);

    let started = std::time::Instant::now();
    assert_eq!(d.get("after").await.unwrap().id, "f");
    let took = started.elapsed();
    // A pause would add its 10 s to the one window waited.
    assert!(
        took < d.retry_pause,
        "one timeout, then a new connection at once: {took:?}"
    );
    let tries: Vec<usize> = server
        .requests()
        .iter()
        .filter(|r| r.path().ends_with("/after"))
        .map(|r| r.connection)
        .collect();
    assert_eq!(tries.len(), 2, "{tries:?}");
    assert!(tries[0] < opened, "the first try took a pooled connection");
    assert!(tries[1] >= opened, "the retry went on a new one");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_request_that_never_gets_an_answer_fails_after_every_attempt_without_pauses() {
    // No answer ever comes, so no answer has to fit in the window: it can be short.
    let server =
        MockServer::start(|_| Reply::json(200, file_json("f", "x", "00", 1)).after(SILENT)).await;
    let mut d = drive(&server);
    d.answer = Duration::from_millis(150);
    d.retry_pause = Duration::from_secs(10);
    let started = std::time::Instant::now();
    let e = d.get("f").await.unwrap_err();
    let took = started.elapsed();
    assert!(matches!(e, SyncError::Offline(_)), "{e:?}");
    // Each attempt is a connection of its own (the retries go on new ones). Counted as the
    // server accepts them, not by the requests it read: on a busy machine an attempt can end
    // before its request is written.
    assert_eq!(
        accepted(&server, 5).await,
        5,
        "the same number of attempts as ever"
    );
    // A pause would add its 10 s to the five windows.
    assert!(
        took < d.retry_pause,
        "five attempts of 150 ms each, no pause after a timeout: {took:?}"
    );
    // A download waits for its answer's head the same way.
    let e = d.download("f").await.unwrap_err();
    assert!(matches!(e, SyncError::Offline(_)), "{e:?}");
    assert_eq!(accepted(&server, 10).await, 10);
}

/// The connections `server` accepted, once it accepted at least `n` (its accepting runs on its
/// own task, a little behind the client), at most [`PATIENCE`] later.
async fn accepted(server: &MockServer, n: usize) -> usize {
    let started = std::time::Instant::now();
    while server.accepted() < n && started.elapsed() < PATIENCE {
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    server.accepted()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_create_with_no_answer_that_drive_carried_out_is_not_made_twice() {
    // Drive makes the folder and the file, but their answers come too late: before sending
    // again, the client looks for them and takes what it finds.
    let made: Arc<Mutex<Vec<serde_json::Value>>> = Arc::default();
    let store = made.clone();
    let server = MockServer::start(move |r: &Recorded| match (r.method.as_str(), r.path()) {
        ("POST", "/drive/v3/files") => {
            let body = r.json();
            let folder = json!({ "id": format!("d{}", store.lock().len()), "name": body["name"],
                "mimeType": "application/vnd.google-apps.folder",
                "appProperties": body["appProperties"] });
            store.lock().push(folder.clone());
            Reply::json(200, folder).after(SILENT)
        }
        ("POST", "/upload/drive/v3/files") => {
            let id = format!("f{}", store.lock().len());
            let file = file_json(&id, "game.sav", &crate::drive::md5_hex(b"sav"), 3);
            store.lock().push(file.clone());
            Reply::json(200, file).after(SILENT)
        }
        ("GET", "/drive/v3/files") => {
            let q = r.query_value("q").unwrap_or_default();
            let files: Vec<serde_json::Value> = store
                .lock()
                .iter()
                .filter(|f| q.contains(&format!("name = '{}'", f["name"].as_str().unwrap())))
                .cloned()
                .collect();
            Reply::json(200, json!({ "files": files }))
        }
        _ => Reply::bytes(404, b""),
    })
    .await;
    let mut d = drive(&server);
    d.answer = WINDOW;
    let mut props = Properties::new();
    props.insert("gameKey".into(), "gba:1a".into());
    let folder = d.create_folder("p", "My Game", &props).await.unwrap();
    assert_eq!(folder.id, "d0");
    assert!(folder.folder);
    let file = d
        .create(
            "d0",
            "game.sav",
            &Properties::new(),
            Content::Bytes(b"sav".to_vec()),
        )
        .await
        .unwrap();
    assert_eq!(file.id, "f1");
    assert_eq!(
        made.lock().len(),
        2,
        "one folder and one file, each made once"
    );
    let posts = server
        .requests()
        .iter()
        .filter(|r| r.method == "POST")
        .count();
    assert_eq!(posts, 2, "neither sent again");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_create_with_no_answer_that_drive_did_not_carry_out_is_sent_again() {
    let posts = Arc::new(AtomicUsize::new(0));
    let seen = posts.clone();
    let server = MockServer::start(move |r: &Recorded| match (r.method.as_str(), r.path()) {
        ("POST", "/drive/v3/files") => {
            let folder = json!({ "id": "d", "name": "gba",
                "mimeType": "application/vnd.google-apps.folder" });
            if seen.fetch_add(1, Ordering::SeqCst) == 0 {
                // Lost before Drive did anything.
                Reply::bytes(503, b"").after(SILENT)
            } else {
                Reply::json(200, folder)
            }
        }
        ("GET", "/drive/v3/files") => Reply::json(200, json!({ "files": [] })),
        _ => Reply::bytes(404, b""),
    })
    .await;
    let mut d = drive(&server);
    d.answer = WINDOW;
    let folder = d
        .create_folder("p", "gba", &Properties::new())
        .await
        .unwrap();
    assert_eq!(folder.id, "d");
    assert_eq!(posts.load(Ordering::SeqCst), 2);
    let looks = server
        .requests()
        .iter()
        .filter(|r| r.method == "GET")
        .count();
    assert_eq!(looks, 1, "looked once before sending again");
}

#[test]
fn the_default_windows_are_the_answer_timeout_and_the_chunks_stall_rule() {
    let d = RestDrive::with_base(
        crate::http::client().unwrap(),
        crate::http::upload_client().unwrap(),
        StaticToken(Secret::new("tok".into())),
        "http://127.0.0.1:9/drive/v3",
        "http://127.0.0.1:9/upload/drive/v3",
    );
    assert_eq!(d.answer, crate::http::ANSWER_TIMEOUT);
    assert_eq!(d.stall, Duration::from_secs(60), "the chunks' stall rule");
}

/// The responder of a multipart upload: a lookup finds nothing, an upload is answered as made.
/// `silent_on` tells which connections never answer an upload.
fn multipart_server(
    silent_on: impl Fn(usize) -> bool + Send + Sync + 'static,
) -> impl Fn(&Recorded) -> Reply + Send + Sync + 'static {
    move |r: &Recorded| match r.method.as_str() {
        "GET" => Reply::json(200, json!({ "files": [] })),
        _ if silent_on(r.connection) => {
            Reply::json(200, file_json("n1", "q.state", "aa", 1)).after(Duration::from_secs(30))
        }
        _ => Reply::json(200, file_json("n1", "q.state", "aa", 1)),
    }
}

/// A drive on `server` whose multipart window is `answer`, taking up to 4 MiB in one request.
fn multipart_drive(server: &MockServer, answer: Duration) -> RestDrive<StaticToken> {
    let mut d = drive(server);
    d.multipart_max = 4 * 1024 * 1024;
    d.answer = answer;
    d
}

/// The multipart uploads the server finished receiving, with the connection each came on.
fn uploads(server: &MockServer) -> Vec<Recorded> {
    server
        .requests()
        .into_iter()
        .filter(|r| r.method == "POST")
        .collect()
}

// On tokio's paused clock (here and below): a sleep moves the time by exactly its length, so the
// test checks the deadline's arithmetic, whatever the machine's speed.
#[tokio::test(start_paused = true)]
async fn the_wait_for_an_answer_includes_the_time_the_buffered_tail_needs() {
    // A body of 384 KiB whose last 256 KiB (all of it, here) took about 160 ms to be taken: the
    // buffers ahead of the line may still hold up to that much, so the answer is waited for
    // its 200 ms and that time.
    let moving = Arc::new(super::Moving::new(
        Duration::from_millis(200),
        Duration::from_millis(200),
        384 * 1024,
    ));
    moving.handed(128 * 1024);
    tokio::time::sleep(Duration::from_millis(80)).await;
    // Still being taken: the window runs from the last piece.
    assert!(moving.overdue().is_none());
    moving.handed(128 * 1024);
    tokio::time::sleep(Duration::from_millis(80)).await;
    // The last piece: the connection asks for nothing more (it stops at the Content-Length).
    moving.handed(128 * 1024);
    let allowed = moving
        .deadline()
        .saturating_duration_since(tokio::time::Instant::now());
    assert_eq!(
        allowed,
        Duration::from_millis(200 + 160),
        "the answer's window and the tail's time"
    );
    assert!(moving.overdue().is_none());
    tokio::time::sleep(allowed + Duration::from_millis(20)).await;
    assert!(moving.overdue().is_some());
}

#[tokio::test(start_paused = true)]
async fn a_body_not_taken_for_a_window_is_overdue_before_it_is_all_handed_over() {
    let moving = super::Moving::new(
        Duration::from_millis(60),
        Duration::from_secs(60),
        1024 * 1024,
    );
    moving.handed(4096);
    assert!(moving.overdue().is_none());
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert!(moving.overdue().is_some());
    moving.handed(4096);
    assert!(
        moving.overdue().is_none(),
        "a piece taken starts the window again"
    );
}

const BODY: usize = 2 * 1024 * 1024;

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_multipart_body_on_a_slow_line_that_keeps_moving_goes_through() {
    // The server takes 16 KiB every 100 ms (about 150 KiB/s): the body needs several windows
    // (1 s) in all, and never stops for one. No total time may end it. The buffers ahead of the
    // line hold more than one window of it when the last piece is taken: the wait for the answer
    // must allow for them (#476: it did not, and the body was lost at its very end).
    let body = 640 * 1024;
    let server = MockServer::start_paced(
        Pace::new(16 * 1024, |_, _| Duration::from_millis(100)),
        multipart_server(|_| false),
    )
    .await;
    let window = Duration::from_secs(1);
    let started = std::time::Instant::now();
    let made = multipart_drive(&server, window)
        .create(
            "p",
            "q.state",
            &Properties::new(),
            Content::Bytes(vec![7; body]),
        )
        .await
        .unwrap();
    let took = started.elapsed();
    assert_eq!(made.id, "n1");
    assert!(
        took > window * 2,
        "the body took more than two windows: {took:?}"
    );
    let sent = uploads(&server);
    assert_eq!(sent.len(), 1, "one attempt was enough");
    assert_eq!(sent[0].connection, 0);
    assert!(sent[0].body.len() > body, "the whole body arrived");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_multipart_body_the_server_stops_reading_is_given_up_after_a_window() {
    // The first connection reads 256 KiB and then nothing more, its socket open. The attempt is
    // lost one window after the last piece the connection took, and the retry goes on a new one.
    let server = MockServer::start_paced(
        Pace::new(16 * 1024, |connection, read| {
            if connection == 0 && read >= 256 * 1024 {
                Duration::from_secs(30)
            } else {
                Duration::ZERO
            }
        }),
        multipart_server(|_| false),
    )
    .await;
    let window = Duration::from_millis(400);
    let started = std::time::Instant::now();
    let made = multipart_drive(&server, window)
        .create(
            "p",
            "q.state",
            &Properties::new(),
            Content::Bytes(vec![7; BODY]),
        )
        .await
        .unwrap();
    let took = started.elapsed();
    assert_eq!(made.id, "n1");
    assert!(took >= window, "not given up before its window: {took:?}");
    assert!(
        took < window * 5,
        "given up after about one window, not a fixed total: {took:?}"
    );
    let sent = uploads(&server);
    assert_eq!(sent.len(), 1, "the stopped body never finished arriving");
    assert!(
        sent[0].connection >= 1,
        "the retry went on a new connection"
    );
    assert!(sent[0].body.len() > BODY);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_multipart_body_read_in_full_but_never_answered_is_given_up_after_the_answer_window() {
    let server = MockServer::start(multipart_server(|connection| connection == 0)).await;
    let window = Duration::from_millis(400);
    let started = std::time::Instant::now();
    let made = multipart_drive(&server, window)
        .create(
            "p",
            "q.state",
            &Properties::new(),
            Content::Bytes(vec![7; BODY]),
        )
        .await
        .unwrap();
    let took = started.elapsed();
    assert_eq!(made.id, "n1");
    assert!(took >= window, "waited for the answer its window: {took:?}");
    assert!(took < window * 5, "and no longer: {took:?}");
    let sent = uploads(&server);
    assert_eq!(sent.len(), 2, "the silent attempt was read in full too");
    assert_eq!(sent[0].connection, 0);
    assert!(
        sent[1].connection >= 1,
        "the retry went on a new connection"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_multipart_upload_that_never_moves_fails_after_every_attempt() {
    // Every connection stops reading: five attempts, then the failure, never a hang.
    let server = MockServer::start_paced(
        Pace::new(16 * 1024, |_, read| {
            if read >= 64 * 1024 {
                Duration::from_secs(30)
            } else {
                Duration::ZERO
            }
        }),
        multipart_server(|_| false),
    )
    .await;
    let window = Duration::from_millis(200);
    let started = std::time::Instant::now();
    let e = multipart_drive(&server, window)
        .create(
            "p",
            "q.state",
            &Properties::new(),
            Content::Bytes(vec![7; BODY]),
        )
        .await
        .unwrap_err();
    let took = started.elapsed();
    assert!(matches!(e, SyncError::Offline(_)), "{e:?}");
    assert!(
        took < window * 5 * 4,
        "five windows, no pause after a timeout: {took:?}"
    );
    assert!(uploads(&server).is_empty());
}

/// A token source counting refreshes: the first token is stale.
struct Rotating {
    refreshed: AtomicUsize,
}

impl TokenSource for Rotating {
    async fn token(&self) -> Result<Secret, SyncError> {
        Ok(Secret::new(format!(
            "t{}",
            self.refreshed.load(Ordering::SeqCst)
        )))
    }

    async fn invalidate(&self, refused: &Secret) {
        // Like Auth: only the token in use is forgotten.
        if refused.expose() == format!("t{}", self.refreshed.load(Ordering::SeqCst)) {
            self.refreshed.fetch_add(1, Ordering::SeqCst);
        }
    }
}

#[tokio::test]
async fn a_401_gets_a_new_token_once() {
    let server = MockServer::start(|r| match r.header("authorization") {
        Some("Bearer t1") => Reply::json(200, file_json("f", "x", "00", 1)),
        _ => Reply::bytes(401, b""),
    })
    .await;
    let tokens = Arc::new(Rotating {
        refreshed: AtomicUsize::new(0),
    });
    let d = RestDrive::with_base(
        crate::http::client().unwrap(),
        crate::http::upload_client().unwrap(),
        tokens.clone(),
        &server.url("/drive/v3"),
        &server.url("/upload/drive/v3"),
    );
    assert_eq!(d.get("f").await.unwrap().id, "f");
    assert_eq!(tokens.refreshed.load(Ordering::SeqCst), 1);
    // Refused again with the new token: sign in again.
    tokens.refreshed.store(5, Ordering::SeqCst);
    assert_eq!(d.get("f").await.unwrap_err(), SyncError::AccessExpired);
}

#[tokio::test]
async fn folders_properties_copies_downloads_quota_and_changes() {
    let server = MockServer::start(|r| match (r.method.as_str(), r.path()) {
        ("POST", "/drive/v3/files") => Reply::json(
            200,
            json!({ "id": "d", "name": "EmuDome", "mimeType": "application/vnd.google-apps.folder" }),
        ),
        ("PATCH", "/drive/v3/files/d") => Reply::json(200, json!({ "id": "d" })),
        ("POST", "/drive/v3/files/f/copy") => Reply::json(200, file_json("c", "copy", "aa", 1)),
        ("GET", "/drive/v3/files/f") => Reply::bytes(200, b"content"),
        ("GET", "/drive/v3/about") => Reply::json(
            200,
            json!({ "storageQuota": { "limit": "16106127360", "usage": "1000" },
                    "user": { "displayName": "N", "emailAddress": "n@example.com" } }),
        ),
        ("GET", "/drive/v3/changes/startPageToken") => {
            Reply::json(200, json!({ "startPageToken": "100" }))
        }
        ("GET", "/drive/v3/changes") => Reply::json(
            200,
            json!({ "newStartPageToken": "101", "changes": [
                { "fileId": "f", "removed": false, "file": file_json("f", "game.sav", "aa", 1) },
                { "fileId": "g", "removed": true } ] }),
        ),
        _ => Reply::bytes(404, b""),
    })
    .await;
    let d = drive(&server);
    let mut props = Properties::new();
    props.insert("kind".into(), "root".into());
    let folder = d.create_folder("root", "EmuDome", &props).await.unwrap();
    assert!(folder.folder);
    assert_eq!(
        server.requests()[0].json(),
        json!({ "name": "EmuDome", "mimeType": "application/vnd.google-apps.folder",
                "parents": ["root"], "appProperties": { "kind": "root" } })
    );
    let mut set = BTreeMap::new();
    set.insert("inUseDevice".to_owned(), Some("dev".to_owned()));
    set.insert("old".to_owned(), None);
    d.set_properties("d", &set).await.unwrap();
    assert_eq!(
        server.requests()[1].json(),
        json!({ "appProperties": { "inUseDevice": "dev", "old": null } })
    );
    assert_eq!(d.copy("f", "p", "copy").await.unwrap().id, "c");
    assert_eq!(
        server.requests()[2].json(),
        json!({ "name": "copy", "parents": ["p"] })
    );
    assert_eq!(d.download("f").await.unwrap(), b"content");
    assert_eq!(
        server.requests()[3].query_value("alt").as_deref(),
        Some("media")
    );
    let q = d.quota().await.unwrap();
    assert_eq!((q.limit, q.usage), (Some(16_106_127_360), 1000));
    let account = d.account().await.unwrap();
    assert_eq!(account.email.as_deref(), Some("n@example.com"));
    assert_eq!(d.changes_start().await.unwrap(), "100");
    let page = d.changes("100").await.unwrap();
    assert_eq!(page.new_start.as_deref(), Some("101"));
    assert_eq!(page.changes.len(), 2);
    assert!(page.changes[1].removed && page.changes[1].file.is_none());
    let last = server.requests().pop().unwrap();
    assert_eq!(last.query_value("pageToken").as_deref(), Some("100"));
    assert_eq!(last.query_value("includeRemoved").as_deref(), Some("true"));
}

#[tokio::test]
async fn a_game_file_streams_to_the_disk_lists_all_and_goes_to_the_trash() {
    let big = vec![9u8; 300_000];
    let body = big.clone();
    let server = MockServer::start(move |r| match (r.method.as_str(), r.path()) {
        ("GET", "/drive/v3/files/rom") => Reply::bytes(200, &body),
        ("GET", "/drive/v3/files") => Reply::json(
            200,
            json!({ "files": [file_json("a", "1a2b.gba", "aa", 1)] }),
        ),
        ("PATCH", "/drive/v3/files/rom") => Reply::json(200, json!({ "id": "rom" })),
        _ => Reply::bytes(404, b""),
    })
    .await;
    let d = drive(&server);
    let dir = TestDir::new("rest-download-to");
    let to = dir.path("rom.part");
    let seen = Arc::new(AtomicUsize::new(0));
    let s = seen.clone();
    let progress = move |done: u64| s.store(done as usize, Ordering::SeqCst);
    let got = d.download_to("rom", &to, &progress).await.unwrap();
    assert_eq!(got.size, 300_000);
    assert_eq!(got.md5, crate::drive::md5_hex(&big));
    assert_eq!(std::fs::read(&to).unwrap(), big);
    assert_eq!(seen.load(Ordering::SeqCst), 300_000);
    assert_eq!(
        server.requests()[0].query_value("alt").as_deref(),
        Some("media")
    );
    assert_eq!(d.list_all().await.unwrap().len(), 1);
    assert_eq!(
        server.requests()[1].query_value("q").as_deref(),
        Some("trashed = false")
    );
    d.trash("rom").await.unwrap();
    assert_eq!(server.requests()[2].json(), json!({ "trashed": true }));
    // Gone on Drive: told apart, nothing written.
    let missing = d.download_to("nope", &dir.path("nope.part"), &|_| {}).await;
    assert!(
        matches!(missing, Err(SyncError::NotFound(_))),
        "{missing:?}"
    );
}

#[tokio::test]
async fn tagged_folders_are_asked_by_their_app_property_and_a_rename_patches_the_name() {
    let server = MockServer::start(|r| match r.path() {
        "/drive/v3/files" => Reply::json(
            200,
            json!({ "files": [{ "id": "r", "name": "Giochi", "parents": ["x"],
                                "mimeType": "application/vnd.google-apps.folder",
                                "appProperties": { "emudomeRoot": "1" } }] }),
        ),
        "/drive/v3/files/r" => Reply::json(
            200,
            json!({ "id": "r", "name": "Nuovo", "mimeType": "application/vnd.google-apps.folder" }),
        ),
        _ => Reply::bytes(404, b""),
    })
    .await;
    let d = drive(&server);
    let found = d.find_tagged("emudomeRoot", "1").await.unwrap();
    assert_eq!(found.len(), 1);
    assert!(found[0].folder);
    assert_eq!(found[0].app_properties["emudomeRoot"], "1");
    let reqs = server.requests();
    assert_eq!(
        reqs[0].query_value("q").as_deref(),
        Some(
            "appProperties has { key='emudomeRoot' and value='1' } and mimeType = \
             'application/vnd.google-apps.folder' and trashed = false"
        )
    );
    assert_eq!(
        reqs[0].query_value("orderBy").as_deref(),
        Some("createdTime")
    );
    let renamed = d.rename("r", "Nuovo").await.unwrap();
    assert_eq!(renamed.name, "Nuovo");
    let reqs = server.requests();
    assert_eq!(reqs[1].method, "PATCH");
    assert_eq!(reqs[1].path(), "/drive/v3/files/r");
    assert_eq!(reqs[1].json(), json!({ "name": "Nuovo" }));
}

// ---- A resumable upload that goes on after a restart (#332) ----

/// The keeper of upload sessions an app would hold in `sync/state.json`, in memory.
#[derive(Default)]
struct MemKeeper(Mutex<BTreeMap<String, PendingUpload>>);

impl UploadKeeper for MemKeeper {
    fn recall(&self, target: &str) -> Option<PendingUpload> {
        self.0.lock().get(target).cloned()
    }

    fn keep(&self, target: &str, pending: &PendingUpload) {
        self.0.lock().insert(target.to_owned(), pending.clone());
    }

    fn forget(&self, target: &str) {
        self.0.lock().remove(target);
    }
}

const TARGET: &str = "create:folder-1/auto.state";

fn is_status(r: &Recorded) -> bool {
    r.header("content-range")
        .is_some_and(|c| c.starts_with("bytes */"))
}

fn opens(server: &MockServer) -> usize {
    server
        .requests()
        .iter()
        .filter(|r| r.query_value("uploadType").as_deref() == Some("resumable"))
        .count()
}

/// A resumable upload that one run cuts off and a second one ("the app started again") picks up.
struct Rig {
    up: Arc<Upload>,
    /// While set, every chunk past the first `chunks_through` is refused with a 503.
    broken: Arc<AtomicBool>,
    /// The answer to the next question about where the session stands, instead of the server's.
    answer: Arc<Mutex<Option<Reply>>>,
    server: MockServer,
    dir: TestDir,
    keeper: Arc<MemKeeper>,
    content: Vec<u8>,
}

impl Rig {
    async fn new(name: &str, chunks_through: usize) -> Self {
        let total = (3 * CHUNK_UNIT + 1000) as usize;
        let content: Vec<u8> = (0..total).map(|i| (i % 251) as u8).collect();
        let up = Arc::new(Upload {
            received: Mutex::new(Vec::new()),
            puts: AtomicUsize::new(0),
        });
        let broken = Arc::new(AtomicBool::new(true));
        let answer: Arc<Mutex<Option<Reply>>> = Arc::default();
        let (down, once) = (broken.clone(), answer.clone());
        let normal = resumable_server(up.clone(), total, move |n| {
            n >= chunks_through && down.load(Ordering::SeqCst)
        });
        let server = MockServer::start(move |r: &Recorded| {
            if is_status(r) {
                if let Some(reply) = once.lock().take() {
                    return reply;
                }
            }
            normal(r)
        })
        .await;
        let dir = TestDir::new(name);
        dir.write("auto.state", &content);
        Self {
            up,
            broken,
            answer,
            server,
            dir,
            keeper: Arc::default(),
            content,
        }
    }

    /// One run: a client of its own (the app started again), the content from the disk.
    async fn run(&self) -> Result<crate::drive::RemoteFile, SyncError> {
        drive(&self.server)
            .create(
                "folder-1",
                "auto.state",
                &Properties::new(),
                Content::File {
                    path: self.dir.path("auto.state"),
                    size: std::fs::metadata(self.dir.path("auto.state"))
                        .unwrap()
                        .len(),
                    sent: None,
                    resume: Some(Resume::new(self.keeper.clone())),
                },
            )
            .await
    }

    /// The first run, cut off: offline, with its session kept.
    async fn cut(&self) {
        let e = self.run().await.unwrap_err();
        assert!(matches!(e, SyncError::Offline(_)), "{e:?}");
        let held = self.keeper.recall(TARGET).expect("the session is kept");
        assert_eq!(held.size, self.content.len() as u64);
        assert_eq!(held.md5, md5_hex(&self.content));
        assert!(
            !format!("{held:?}").contains("/session/1"),
            "the session URL stays out of any log"
        );
        self.broken.store(false, Ordering::SeqCst);
    }
}

#[tokio::test]
async fn a_kept_session_goes_on_from_what_drive_holds_after_a_restart() {
    let rig = Rig::new("resume-restart", 1).await;
    rig.cut().await;
    assert_eq!(rig.up.received.lock().len(), CHUNK_UNIT as usize);
    let before = server_len(&rig);

    let made = rig.run().await.unwrap();
    assert_eq!(made.id, "big");
    assert_eq!(*rig.up.received.lock(), rig.content);
    assert_eq!(opens(&rig.server), 1, "the same session, not a new one");
    assert!(
        rig.keeper.0.lock().is_empty(),
        "nothing kept once it is done"
    );
    let reqs = rig.server.requests();
    let total = rig.content.len();
    assert_eq!(
        reqs[before].header("content-range"),
        Some(format!("bytes */{total}").as_str()),
        "asked where it stands first"
    );
    assert!(
        reqs[before + 1]
            .header("content-range")
            .is_some_and(|c| c.starts_with(&format!("bytes {CHUNK_UNIT}-"))),
        "then the next chunk, not the first"
    );
    assert!(reqs[before..]
        .iter()
        .all(|r| r.header("authorization").is_none()));
}

fn server_len(rig: &Rig) -> usize {
    rig.server.requests().len()
}

#[tokio::test]
async fn a_file_changed_since_the_cut_begins_again_with_a_new_session() {
    let rig = Rig::new("resume-changed", 1).await;
    rig.cut().await;
    // Same size, other bytes: the session holds a different file.
    let mut changed = rig.content.clone();
    changed[10] ^= 0xff;
    rig.dir.write("auto.state", &changed);
    rig.up.received.lock().clear();

    rig.run().await.unwrap();
    assert_eq!(opens(&rig.server), 2);
    assert_eq!(*rig.up.received.lock(), changed);
    assert!(rig.keeper.0.lock().is_empty());
}

#[tokio::test]
async fn a_session_drive_no_longer_knows_begins_again() {
    let rig = Rig::new("resume-gone", 1).await;
    rig.cut().await;
    *rig.answer.lock() = Some(Reply::bytes(404, b""));
    rig.up.received.lock().clear();

    rig.run().await.unwrap();
    assert_eq!(opens(&rig.server), 2);
    assert_eq!(*rig.up.received.lock(), rig.content);
    assert!(rig.keeper.0.lock().is_empty());
}

#[tokio::test]
async fn an_answer_that_is_none_of_the_expected_begins_again() {
    let rig = Rig::new("resume-odd", 1).await;
    rig.cut().await;
    *rig.answer.lock() = Some(Reply::bytes(500, b""));
    rig.up.received.lock().clear();

    rig.run().await.unwrap();
    assert_eq!(opens(&rig.server), 2);
    assert_eq!(*rig.up.received.lock(), rig.content);
}

#[tokio::test]
async fn an_upload_that_had_finished_is_not_sent_again() {
    let rig = Rig::new("resume-done", 1).await;
    rig.cut().await;
    let total = rig.content.len() as u64;
    *rig.answer.lock() = Some(Reply::json(
        200,
        file_json("big", "auto.state", "ff", total),
    ));
    let (before, puts) = (server_len(&rig), rig.up.puts.load(Ordering::SeqCst));

    let made = rig.run().await.unwrap();
    assert_eq!(made.id, "big");
    assert_eq!(
        server_len(&rig),
        before + 1,
        "only the question about the session"
    );
    assert_eq!(rig.up.puts.load(Ordering::SeqCst), puts, "no chunk sent");
    assert_eq!(opens(&rig.server), 1);
    assert!(rig.keeper.0.lock().is_empty());
}

#[tokio::test]
async fn a_session_that_holds_nothing_goes_on_from_the_first_byte() {
    // 308 without a `Range`: nothing received yet, the same session from byte 0.
    let rig = Rig::new("resume-empty", 0).await;
    rig.cut().await;
    assert!(rig.up.received.lock().is_empty());
    *rig.answer.lock() = Some(Reply::bytes(308, b""));
    let before = server_len(&rig);

    rig.run().await.unwrap();
    assert_eq!(opens(&rig.server), 1);
    assert_eq!(*rig.up.received.lock(), rig.content);
    let reqs = rig.server.requests();
    assert!(reqs[before + 1]
        .header("content-range")
        .is_some_and(|c| c.starts_with("bytes 0-")));
}

#[tokio::test]
async fn a_session_opened_for_other_metadata_is_not_used() {
    let rig = Rig::new("resume-other", 1).await;
    rig.cut().await;
    // The same file name and bytes, but a different request: another set of properties.
    let mut props = Properties::new();
    props.insert("device".into(), "other".into());
    rig.up.received.lock().clear();
    drive(&rig.server)
        .create(
            "folder-1",
            "auto.state",
            &props,
            Content::File {
                path: rig.dir.path("auto.state"),
                size: rig.content.len() as u64,
                sent: None,
                resume: Some(Resume::new(rig.keeper.clone())),
            },
        )
        .await
        .unwrap();
    assert_eq!(
        opens(&rig.server),
        2,
        "the kept session would name the file otherwise"
    );
    assert_eq!(*rig.up.received.lock(), rig.content);
}

#[tokio::test]
async fn a_stopped_upload_gives_its_session_up() {
    // The session is kept before the first chunk, and the X takes it back.
    let total = (2 * CHUNK_UNIT + 1000) as usize;
    let content: Vec<u8> = (0..total).map(|i| (i % 239) as u8).collect();
    let up = Arc::new(Upload {
        received: Mutex::new(Vec::new()),
        puts: AtomicUsize::new(0),
    });
    let server = MockServer::start(resumable_server(up.clone(), total, |_| false)).await;
    let dir = TestDir::new("resume-stopped");
    dir.write("auto.state", &content);
    let keeper = Arc::new(MemKeeper::default());
    let cancel = Arc::new(AtomicBool::new(false));
    let kept_first = Arc::new(AtomicBool::new(false));
    let (stop, seen, held) = (cancel.clone(), kept_first.clone(), keeper.clone());
    let source = GameSource::open(&dir.path("auto.state"))
        .unwrap()
        .watched(
            cancel,
            Arc::new(move |done| {
                if done == 0 {
                    seen.store(held.recall(TARGET).is_some(), Ordering::SeqCst);
                } else {
                    stop.store(true, Ordering::SeqCst);
                }
            }),
        )
        .resumable(Resume::new(keeper.clone()));
    let e = drive(&server)
        .create(
            "folder-1",
            "auto.state",
            &Properties::new(),
            Content::Source(Arc::new(source)),
        )
        .await
        .unwrap_err();
    assert_eq!(e, SyncError::Cancelled);
    assert!(
        kept_first.load(Ordering::SeqCst),
        "kept before the first chunk"
    );
    assert!(keeper.0.lock().is_empty(), "given up with the X");
}
