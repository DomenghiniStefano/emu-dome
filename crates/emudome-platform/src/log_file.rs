//! The log file (Trello #44, `about.log` exports it): every log line also goes to
//! `<app local data>/logs/emudome.log`, so a packaged build (no console on Windows, logcat on
//! Android) still has something to attach to a problem report.
//!
//! [`Tee`] wraps the system's logger (stderr / logcat): each line it lets through is formatted on
//! the calling thread and handed to the `emudome-log` thread, which writes it. No thread that logs
//! ever touches the disk (engineering rule 4: the emulation thread and the audio callback log);
//! when the queue is full, lines are dropped and counted. Until the shell knows the data folder
//! ([`attach`]), the lines wait in memory (at most [`EARLY_LINES`]). The previous run's file is
//! kept beside it as `emudome-previous.log`. A file that reaches [`MAX_BYTES`] rolls over to
//! `emudome.log.1` and a fresh one starts, so the newest lines are kept; identical consecutive
//! lines are written once, then `... (repeated N times)`.

use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender, TrySendError};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// The file's name in the logs folder.
pub const FILE_NAME: &str = "emudome.log";
/// The previous run's file.
pub const PREVIOUS_NAME: &str = "emudome-previous.log";
/// Lines kept in memory before the folder is known.
pub const EARLY_LINES: usize = 2000;
/// The size one file reaches before it rolls over to [`SEGMENT_NAME`].
pub const MAX_BYTES: u64 = 8 * 1024 * 1024;
/// The older part of this run's log, once [`FILE_NAME`] has rolled over.
pub const SEGMENT_NAME: &str = "emudome.log.1";
/// Lines waiting for the writer.
const QUEUE: usize = 4096;

enum Msg {
    Line(String),
    Attach(PathBuf, std::sync::mpsc::Sender<std::io::Result<PathBuf>>),
}

struct Shared {
    tx: SyncSender<Msg>,
    dropped: AtomicU64,
    path: Mutex<Option<PathBuf>>,
}

static SHARED: OnceLock<Shared> = OnceLock::new();

/// The system's logger, with every line it lets through also written to the file.
pub struct Tee {
    inner: Box<dyn log::Log>,
}

impl Tee {
    /// Wraps `inner` and starts the writer thread (once per process).
    pub fn new(inner: Box<dyn log::Log>) -> Self {
        SHARED.get_or_init(|| {
            let (tx, rx) = sync_channel(QUEUE);
            if let Err(e) = std::thread::Builder::new()
                .name("emudome-log".into())
                .spawn(move || write_loop(rx))
            {
                eprintln!("log file thread not started: {e}");
            }
            Shared {
                tx,
                dropped: AtomicU64::new(0),
                path: Mutex::new(None),
            }
        });
        Self { inner }
    }
}

impl log::Log for Tee {
    fn enabled(&self, metadata: &log::Metadata) -> bool {
        self.inner.enabled(metadata)
    }

    fn log(&self, record: &log::Record) {
        if !self.inner.enabled(record.metadata()) {
            return;
        }
        self.inner.log(record);
        if let Some(shared) = SHARED.get() {
            let line = format_line(now_ms(), record.level(), record.target(), record.args());
            if let Err(TrySendError::Full(_)) = shared.tx.try_send(Msg::Line(line)) {
                shared.dropped.fetch_add(1, Ordering::Relaxed);
            }
        }
    }

    fn flush(&self) {
        self.inner.flush();
    }
}

/// Starts writing the log into `dir` (created if needed): the previous run's file becomes
/// [`PREVIOUS_NAME`], the lines logged so far go first. Waits for the writer; returns the file.
pub fn attach(dir: &Path) -> std::io::Result<PathBuf> {
    let shared = SHARED
        .get()
        .ok_or_else(|| std::io::Error::other("logging not started"))?;
    let (tx, rx) = std::sync::mpsc::channel();
    shared
        .tx
        .send(Msg::Attach(dir.to_path_buf(), tx))
        .map_err(|_| std::io::Error::other("log writer stopped"))?;
    let path = rx
        .recv()
        .map_err(|_| std::io::Error::other("log writer stopped"))??;
    if let Ok(mut slot) = shared.path.lock() {
        *slot = Some(path.clone());
    }
    Ok(path)
}

/// This run's log file, once [`attach`] succeeded.
pub fn current() -> Option<PathBuf> {
    SHARED.get()?.path.lock().ok()?.clone()
}

/// The bytes written so far in this run (everything the writer has received is flushed after
/// each line): the rolled-over segment, if any, then the current file.
pub fn read_current() -> std::io::Result<Vec<u8>> {
    let path = current().ok_or_else(|| std::io::Error::other("no log file in this run"))?;
    read_with_segment(&path)
}

fn read_with_segment(path: &Path) -> std::io::Result<Vec<u8>> {
    let mut bytes = path
        .with_file_name(SEGMENT_NAME)
        .exists()
        .then(|| std::fs::read(path.with_file_name(SEGMENT_NAME)))
        .transpose()?
        .unwrap_or_default();
    bytes.extend(std::fs::read(path)?);
    Ok(bytes)
}

fn write_loop(rx: Receiver<Msg>) {
    let mut sink = Sink::default();
    loop {
        let msg = match rx.recv_timeout(Duration::from_secs(1)) {
            Ok(msg) => msg,
            Err(RecvTimeoutError::Timeout) => {
                // A quiet second: a run of repeats has ended, say so.
                sink.flush_repeats();
                continue;
            }
            Err(RecvTimeoutError::Disconnected) => break,
        };
        match msg {
            Msg::Line(line) => sink.line(line),
            Msg::Attach(dir, reply) => {
                // The reply's receiver may be gone: nothing else to tell.
                let _ = reply.send(sink.attach(&dir));
            }
        }
        if let Some(shared) = SHARED.get() {
            let dropped = shared.dropped.swap(0, Ordering::Relaxed);
            if dropped > 0 {
                sink.line(format!(
                    "[log] {dropped} lines dropped (the writer fell behind)\n"
                ));
            }
        }
    }
}

/// Where the writer puts the lines: memory until a file exists.
#[derive(Default)]
struct Sink {
    early: Vec<String>,
    file: Option<File>,
    dir: PathBuf,
    written: u64,
    /// The last line written, without its time, and how many identical ones followed it unwritten.
    last: Option<String>,
    repeats: u64,
    /// The newest of those unwritten identical lines (with its time), written as is if only one.
    latest: Option<String>,
}

/// A line without its leading time (`utc` is fixed width, so the first space ends it).
fn body(line: &str) -> &str {
    line.split_once(' ').map_or(line, |(_, rest)| rest)
}

impl Sink {
    /// A line from the loggers: an identical one right after the last is only counted.
    fn line(&mut self, line: String) {
        if self.last.as_deref() == Some(body(&line)) {
            self.repeats += 1;
            self.latest = Some(line);
            return;
        }
        self.flush_repeats();
        self.last = Some(body(&line).to_owned());
        self.emit(line);
    }

    /// Ends a run of repeats: a single one is written as the line itself, two or more as
    /// `... (repeated N times)`.
    fn flush_repeats(&mut self) {
        let n = std::mem::take(&mut self.repeats);
        let latest = self.latest.take();
        match (n, latest) {
            (0, _) | (_, None) => {}
            (1, Some(line)) => self.emit(line),
            (n, Some(_)) => self.emit(format!(
                "{} INFO  log: ... (repeated {n} times)\n",
                utc(now_ms())
            )),
        }
    }

    fn emit(&mut self, line: String) {
        if self.file.is_none() {
            if self.early.len() < EARLY_LINES {
                self.early.push(line);
            }
            return;
        }
        if self.written + line.len() as u64 > MAX_BYTES {
            self.rotate();
        }
        if let Some(file) = &mut self.file {
            // A log line that cannot be written has nowhere else to go but stderr.
            if let Err(e) = file.write_all(line.as_bytes()).and_then(|()| file.flush()) {
                eprintln!("log file not written: {e}");
            }
            self.written += line.len() as u64;
        }
    }

    /// The full file becomes [`SEGMENT_NAME`] (the one before it is lost) and a fresh one starts,
    /// so the most recent lines are always kept and the disk use stays under twice [`MAX_BYTES`].
    fn rotate(&mut self) {
        self.file = None;
        let path = self.dir.join(FILE_NAME);
        // Losing the older segment is the point; a rename that fails leaves the file to truncate.
        let _ = std::fs::rename(&path, self.dir.join(SEGMENT_NAME));
        match File::create(&path) {
            Ok(file) => self.file = Some(file),
            Err(e) => eprintln!("log file not rotated: {e}"),
        }
        self.written = 0;
        if self.file.is_some() {
            let note = format!("[log] continued from {SEGMENT_NAME}\n");
            self.written = note.len() as u64;
            if let Some(file) = &mut self.file {
                if let Err(e) = file.write_all(note.as_bytes()) {
                    eprintln!("log file not written: {e}");
                }
            }
        }
    }

    fn attach(&mut self, dir: &Path) -> std::io::Result<PathBuf> {
        std::fs::create_dir_all(dir)?;
        let path = dir.join(FILE_NAME);
        if path.exists() {
            // The previous run's file is only for the user to look at: losing it is fine.
            let _ = std::fs::rename(&path, dir.join(PREVIOUS_NAME));
        }
        // The run before's segment is not this run's: it must not be exported with it.
        let _ = std::fs::remove_file(dir.join(SEGMENT_NAME));
        self.file = Some(File::create(&path)?);
        self.dir = dir.to_path_buf();
        self.written = 0;
        for line in std::mem::take(&mut self.early) {
            self.emit(line);
        }
        Ok(path)
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

/// One line of the file: `2026-11-22T10:15:00.123Z INFO  target: message`.
fn format_line(ms: u64, level: log::Level, target: &str, args: &std::fmt::Arguments<'_>) -> String {
    format!("{} {level:<5} {target}: {args}\n", utc(ms))
}

/// `ms` since the Unix epoch as an ISO 8601 UTC time (no time-zone library: days to a civil
/// date, Howard Hinnant's algorithm).
fn utc(ms: u64) -> String {
    let secs = ms / 1000;
    let days = i64::try_from(secs / 86_400).unwrap_or(0);
    let rem = secs % 86_400;
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60,
        ms % 1000
    )
}

#[cfg(test)]
mod tests {
    use super::{
        format_line, read_with_segment, utc, Sink, EARLY_LINES, FILE_NAME, MAX_BYTES,
        PREVIOUS_NAME, SEGMENT_NAME,
    };

    #[test]
    fn times_are_utc_iso_8601() {
        assert_eq!(utc(0), "1970-01-01T00:00:00.000Z");
        // 2026-11-22T10:15:30.250Z
        assert_eq!(utc(1_795_342_530_250), "2026-11-22T10:15:30.250Z");
        // A leap day.
        assert_eq!(utc(951_782_400_000), "2000-02-29T00:00:00.000Z");
    }

    #[test]
    fn a_line_has_the_time_level_target_and_message() {
        let line = format_line(0, log::Level::Warn, "emudome", &format_args!("x = {}", 1));
        assert_eq!(line, "1970-01-01T00:00:00.000Z WARN  emudome: x = 1\n");
    }

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("emudome-log-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn early_lines_go_first_and_the_previous_file_is_kept() {
        let dir = temp_dir("early");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(FILE_NAME), "old run\n").unwrap();
        let mut sink = Sink::default();
        sink.line("one\n".into());
        sink.line("two\n".into());
        let path = sink.attach(&dir).unwrap();
        sink.line("three\n".into());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "one\ntwo\nthree\n");
        assert_eq!(
            std::fs::read_to_string(dir.join(PREVIOUS_NAME)).unwrap(),
            "old run\n"
        );
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn memory_and_the_file_are_bounded() {
        let mut sink = Sink::default();
        for i in 0..EARLY_LINES + 10 {
            sink.line(format!("t x{i}\n"));
        }
        assert_eq!(sink.early.len(), EARLY_LINES);
    }

    #[test]
    fn a_full_file_rolls_over_and_keeps_the_newest_lines() {
        let dir = temp_dir("full");
        let mut sink = Sink::default();
        let path = sink.attach(&dir).unwrap();
        let chunk = "y".repeat(1024 * 1024 - 20);
        let total = MAX_BYTES / (1024 * 1024) * 2 + 3;
        for i in 0..total {
            sink.line(format!("t {i:04} {chunk}\n"));
        }
        let len = std::fs::metadata(&path).unwrap().len();
        assert!(len <= MAX_BYTES, "{len}");
        let segment = dir.join(SEGMENT_NAME);
        assert!(std::fs::metadata(&segment).unwrap().len() <= MAX_BYTES);
        let all = String::from_utf8(read_with_segment(&path).unwrap()).unwrap();
        assert!(all.contains(&format!("t {:04} ", total - 1)), "newest kept");
        assert!(!all.contains("t 0000 "), "oldest dropped");
        let first = std::fs::read_to_string(&path).unwrap();
        assert!(first.starts_with("[log] continued from"));
        drop(sink);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_new_run_writes_even_when_the_last_one_filled_the_log() {
        let dir = temp_dir("rerun");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(FILE_NAME), vec![b'z'; MAX_BYTES as usize]).unwrap();
        std::fs::write(dir.join(PREVIOUS_NAME), "older\n").unwrap();
        std::fs::write(dir.join(SEGMENT_NAME), "segment\n").unwrap();
        let mut sink = Sink::default();
        let path = sink.attach(&dir).unwrap();
        sink.line("t hello\n".into());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "t hello\n");
        assert!(!dir.join(SEGMENT_NAME).exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn identical_consecutive_lines_are_counted() {
        let dir = temp_dir("repeat");
        let mut sink = Sink::default();
        let path = sink.attach(&dir).unwrap();
        for _ in 0..5 {
            sink.line("2026-01-01T00:00:00.000Z WARN  core: Illegal opcode\n".into());
        }
        // Same text, later time: still a repeat.
        sink.line("2026-01-01T00:00:01.000Z WARN  core: Illegal opcode\n".into());
        sink.line("2026-01-01T00:00:02.000Z WARN  core: other\n".into());
        sink.line("2026-01-01T00:00:03.000Z ERROR core: other\n".into());
        sink.flush_repeats();
        let text = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<&str> = text.lines().collect();
        assert_eq!(lines.len(), 4, "{text}");
        assert!(lines[0].ends_with("Illegal opcode"));
        assert!(lines[1].ends_with("... (repeated 5 times)"));
        assert!(lines[2].ends_with("WARN  core: other"));
        assert!(lines[3].ends_with("ERROR core: other"));
        drop(sink);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    fn written_lines(name: &str, input: &[&str], flush_at_end: bool) -> (Vec<String>, u64, u64) {
        let dir = temp_dir(name);
        let mut sink = Sink::default();
        let path = sink.attach(&dir).unwrap();
        for l in input {
            sink.line(format!("2026-01-01T00:00:00.000Z INFO  log: {l}\n"));
        }
        if flush_at_end {
            sink.flush_repeats();
        }
        let text = std::fs::read_to_string(&path).unwrap();
        let size = std::fs::metadata(&path).unwrap().len();
        let counted = sink.written;
        drop(sink);
        std::fs::remove_dir_all(&dir).unwrap();
        (text.lines().map(str::to_owned).collect(), size, counted)
    }

    #[test]
    fn one_repeat_is_written_as_the_line_again() {
        let (lines, size, counted) = written_lines("one", &["a", "a", "b"], true);
        assert_eq!(lines.len(), 3, "{lines:?}");
        assert!(lines[0].ends_with("log: a") && lines[1].ends_with("log: a"));
        assert!(lines.iter().all(|l| !l.contains("repeated")));
        assert_eq!(size, counted);
        // Also when it is flushed by a quiet second.
        let (lines, size, counted) = written_lines("one-end", &["a", "a"], true);
        assert_eq!(lines.len(), 2, "{lines:?}");
        assert_eq!(size, counted);
    }

    #[test]
    fn two_repeats_are_summarised() {
        let (lines, size, counted) = written_lines("two", &["a", "a", "a", "b"], true);
        assert_eq!(lines.len(), 3, "{lines:?}");
        assert!(lines[1].ends_with("... (repeated 2 times)"));
        assert_eq!(size, counted);
    }

    #[test]
    fn pairs_and_alternating_lines_never_give_a_one_time_summary() {
        let (lines, size, counted) =
            written_lines("pairs", &["a", "a", "b", "b", "a", "a", "b", "b"], true);
        assert_eq!(lines.len(), 8, "{lines:?}");
        assert!(lines.iter().all(|l| !l.contains("repeated")));
        assert_eq!(size, counted);
        let (lines, _, _) = written_lines("alt", &["a", "b", "a", "b"], true);
        assert_eq!(lines.len(), 4, "{lines:?}");
    }
}
