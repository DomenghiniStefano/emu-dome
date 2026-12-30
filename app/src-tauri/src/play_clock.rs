//! The play time stopwatch (Trello #298): counts only the time the core runs.
//!
//! A game's play time is shown in the library and synced between devices (#185), so a game left
//! paused, in the quick menu or in the background (`general.bgpause`) must not add to it. Every
//! one of those pauses reaches the session as `Command::SetPaused`, which sets
//! `Stats::paused`: that flag is the one signal read here, by [`Sampler`]. Fast forward counts
//! as the real time it takes. The clock is a pure state machine with every time passed in.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use emudome_core::Shared;
use parking_lot::Mutex;

/// How often the pause flag is read. A pause is counted up to this long late or early.
const SAMPLE_EVERY: Duration = Duration::from_millis(100);

/// Time accumulated while running; stopped and started by the caller.
#[derive(Debug, Clone, Copy)]
pub struct Stopwatch {
    total: Duration,
    /// Since when it runs; none while stopped.
    running_since: Option<Instant>,
}

impl Stopwatch {
    /// A stopwatch that is running from `now`.
    pub fn started(now: Instant) -> Self {
        Self {
            total: Duration::ZERO,
            running_since: Some(now),
        }
    }

    /// Runs (`true`) or stops (`false`) as of `now`; the same state again changes nothing.
    pub fn set_running(&mut self, running: bool, now: Instant) {
        match (running, self.running_since) {
            (true, None) => self.running_since = Some(now),
            (false, Some(since)) => {
                self.total += now.saturating_duration_since(since);
                self.running_since = None;
            }
            (true, Some(_)) | (false, None) => {}
        }
    }

    /// The time counted up to `now`.
    pub fn total(&self, now: Instant) -> Duration {
        match self.running_since {
            Some(since) => self.total + now.saturating_duration_since(since),
            None => self.total,
        }
    }

    /// The whole seconds counted up to `now`, taken off the count (the part of a second stays).
    pub fn take_secs(&mut self, now: Instant) -> u64 {
        let total = self.total(now);
        let secs = total.as_secs();
        self.total = total - Duration::from_secs(secs);
        self.running_since = self.running_since.map(|_| now);
        secs
    }
}

/// A stopwatch fed from the open game's pause flag by a small thread, until [`Sampler::finish`].
pub struct Sampler {
    clock: Arc<Mutex<Stopwatch>>,
    shared: Arc<Shared>,
    stop: Arc<AtomicBool>,
}

impl Sampler {
    /// Starts counting for the game whose state is `shared`.
    pub fn start(shared: Arc<Shared>) -> Self {
        let now = Instant::now();
        let mut clock = Stopwatch::started(now);
        clock.set_running(!shared.stats.lock().paused, now);
        let sampler = Self {
            clock: Arc::new(Mutex::new(clock)),
            shared,
            stop: Arc::new(AtomicBool::new(false)),
        };
        let (clock, shared, stop) = (
            sampler.clock.clone(),
            sampler.shared.clone(),
            sampler.stop.clone(),
        );
        let spawned = std::thread::Builder::new()
            .name("play-clock".into())
            .spawn(move || {
                while !stop.load(Ordering::Relaxed) {
                    std::thread::sleep(SAMPLE_EVERY);
                    let running = !shared.stats.lock().paused;
                    clock.lock().set_running(running, Instant::now());
                }
            });
        if let Err(e) = spawned {
            // Without the thread only the start and the end are read: the whole open time
            // counts unless the game is paused at the end.
            log::warn!("play clock thread: {e}");
        }
        sampler
    }

    /// The whole seconds counted since the last take, the clock going on: for them to be written
    /// before the game ends.
    pub fn take(&self) -> u64 {
        self.clock.lock().take_secs(Instant::now())
    }

    /// Stops the thread and gives the whole seconds counted and not taken.
    pub fn finish(self) -> u64 {
        self.stop.store(true, Ordering::Relaxed);
        let now = Instant::now();
        let mut clock = self.clock.lock();
        clock.set_running(!self.shared.stats.lock().paused, now);
        clock.total(now).as_secs()
    }
}

impl Drop for Sampler {
    /// A sampler dropped without [`Sampler::finish`] (a game let go) still ends its thread, which
    /// would otherwise keep the game's `Shared` (its frame buffers) alive for the whole run.
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(base: Instant, secs: u64) -> Instant {
        base + Duration::from_secs(secs)
    }

    #[test]
    fn counts_the_time_it_runs() {
        let t0 = Instant::now();
        let clock = Stopwatch::started(t0);
        assert_eq!(clock.total(at(t0, 90)), Duration::from_secs(90));
    }

    #[test]
    fn taken_seconds_are_counted_once() {
        let t0 = Instant::now();
        let mut clock = Stopwatch::started(t0);
        assert_eq!(clock.take_secs(t0 + Duration::from_millis(10_600)), 10);
        assert_eq!(clock.total(t0 + Duration::from_millis(12_600)).as_secs(), 2);
        clock.set_running(false, at(t0, 20));
        assert_eq!(clock.take_secs(at(t0, 90)), 10);
        assert_eq!(clock.total(at(t0, 90)).as_secs(), 0);
    }

    #[test]
    fn a_stopped_stretch_is_left_out() {
        let t0 = Instant::now();
        let mut clock = Stopwatch::started(t0);
        clock.set_running(false, at(t0, 10));
        clock.set_running(true, at(t0, 70));
        assert_eq!(clock.total(at(t0, 100)), Duration::from_secs(40));
    }

    #[test]
    fn nothing_is_added_while_stopped() {
        let t0 = Instant::now();
        let mut clock = Stopwatch::started(t0);
        clock.set_running(false, at(t0, 5));
        assert_eq!(clock.total(at(t0, 500)), Duration::from_secs(5));
    }

    #[test]
    fn the_same_state_again_changes_nothing() {
        let t0 = Instant::now();
        let mut clock = Stopwatch::started(t0);
        clock.set_running(true, at(t0, 30));
        clock.set_running(false, at(t0, 40));
        clock.set_running(false, at(t0, 90));
        assert_eq!(clock.total(at(t0, 200)), Duration::from_secs(40));
    }

    #[test]
    fn a_time_before_the_last_change_never_goes_negative() {
        let t0 = Instant::now();
        let mut clock = Stopwatch::started(at(t0, 10));
        clock.set_running(false, t0);
        assert_eq!(clock.total(t0), Duration::ZERO);
    }
}
