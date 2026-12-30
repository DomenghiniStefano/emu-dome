//! When what could not go to Drive is tried again: a pure schedule, the time and the network
//! handed in. What waits is durable (`sync/state.json`, [`crate::service`]); this is only how
//! long this run holds back.
//!
//! - A connection, Drive or disk failure: again after [`FIRST_DELAY`], doubled at every failure
//!   in a row, never more than [`MAX_DELAY`]; at once when a network the system had said was gone
//!   is back, or when anything else went through meanwhile.
//! - A failure of one game's own (a file that cannot be read, a request Drive refuses): that
//!   game waits alone ([`Stuck`]), doubling up to [`STUCK_MAX`], and holds no other back; its
//!   going through, by itself or by the user, ends the wait.
//! - An access that expired or a sign-in gone: not before something went through (the sign-in).
//! - A full Drive: the space is asked about every [`ROOM_CHECK`], and the upload tried only once
//!   it fits.

use std::time::{Duration, Instant};

use crate::SyncError;

/// The wait after a first failure, and the rest after a try that went through.
pub const FIRST_DELAY: Duration = Duration::from_secs(30);
/// The longest wait between two tries of a failure that may pass by itself.
pub const MAX_DELAY: Duration = Duration::from_secs(5 * 60);
/// The longest wait between two tries of a game whose own files or requests fail.
pub const STUCK_MAX: Duration = Duration::from_secs(2 * 60 * 60);
/// How often a full Drive is asked whether it has room again.
pub const ROOM_CHECK: Duration = Duration::from_secs(15 * 60);

/// What a failure waits for. The order ranks them: the higher one holds back the rest.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Wait {
    /// Nothing: not a failure to try again (stopped by the user).
    No,
    /// The connection, Drive or the disk: tried again, waiting longer each time.
    Backoff,
    /// Room on Drive for `needed` bytes.
    Room { needed: u64 },
    /// A sign-in.
    SignIn,
}

/// What `e` waits for.
pub fn wait_after(e: &SyncError) -> Wait {
    match e {
        SyncError::Offline(_)
        | SyncError::TimedOut(_)
        | SyncError::Request(_)
        | SyncError::NotFound(_)
        | SyncError::NoRoom { .. }
        | SyncError::Local(..)
        | SyncError::GameUnreadable { .. }
        | SyncError::IndexReadFailed(..)
        | SyncError::Credentials(_)
        | SyncError::ChangedWhileSending => Wait::Backoff,
        SyncError::QuotaFull { needed, .. } => Wait::Room { needed: *needed },
        SyncError::NotConfigured
        | SyncError::NotSignedIn
        | SyncError::SignInFailed(..)
        | SyncError::SignInUnsupported
        | SyncError::AccessExpired => Wait::SignIn,
        SyncError::Cancelled | SyncError::GameOpen => Wait::No,
    }
}

/// Whether `e` says Drive cannot be reached at all: trying the next game now is no use.
pub fn unreachable(e: &SyncError) -> bool {
    matches!(e, SyncError::Offline(_) | SyncError::TimedOut(_))
}

/// Whether `e` is one game's own failure: not the connection, the sign-in, the space, nor the
/// index or the credential store every game goes through.
pub fn of_one_game(e: &SyncError) -> bool {
    let shared = matches!(
        e,
        SyncError::IndexReadFailed(..) | SyncError::Credentials(_)
    );
    wait_after(e) == Wait::Backoff && !unreachable(e) && !shared
}

/// The wait of one game that fails by itself.
#[derive(Debug, Default)]
pub struct Stuck {
    failures: u32,
    next: Option<Instant>,
}

impl Stuck {
    pub fn due(&self, now: Instant) -> bool {
        self.next.is_none_or(|at| now >= at)
    }

    pub fn failed(&mut self, now: Instant) {
        self.failures = self.failures.saturating_add(1);
        self.next = Some(now + delay(self.failures, STUCK_MAX));
    }
}

/// What to do now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Due {
    No,
    Try,
    /// Ask Drive for its space first: `needed` bytes must fit.
    Room(u64),
}

/// The waiting of this run.
#[derive(Debug, Default)]
pub struct Schedule {
    failures: u32,
    next: Option<Instant>,
    hold: Option<Hold>,
    was_offline: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Hold {
    SignIn,
    Room(u64),
}

/// The wait after `failures` in a row (from 1), at most `cap`.
fn delay(failures: u32, cap: Duration) -> Duration {
    let doubled = 1u32 << failures.saturating_sub(1).min(16);
    FIRST_DELAY.saturating_mul(doubled).min(cap)
}

impl Schedule {
    /// Whether something waiting may be tried at `now`, the system saying there is a network
    /// (`online`) or none.
    pub fn due(&mut self, online: bool, now: Instant) -> Due {
        if !online {
            self.was_offline = true;
            return Due::No;
        }
        if std::mem::take(&mut self.was_offline) {
            self.failures = 0;
            self.next = None;
        }
        if self.hold == Some(Hold::SignIn) || self.next.is_some_and(|at| now < at) {
            return Due::No;
        }
        match self.hold {
            Some(Hold::Room(needed)) => Due::Room(needed),
            Some(Hold::SignIn) => Due::No,
            None => Due::Try,
        }
    }

    /// A transfer failed at `now`. A hold (sign-in, room) is lifted only by something that went
    /// through or by the room being there, never by another failure.
    pub fn failed(&mut self, wait: Wait, now: Instant) {
        match wait {
            Wait::No => {}
            Wait::Backoff => {
                self.failures = self.failures.saturating_add(1);
                self.next = Some(now + delay(self.failures, MAX_DELAY));
            }
            Wait::Room { needed } => {
                if self.hold != Some(Hold::SignIn) {
                    self.hold = Some(Hold::Room(needed));
                }
                self.next = Some(now + ROOM_CHECK);
            }
            Wait::SignIn => self.hold = Some(Hold::SignIn),
        }
    }

    /// Something went through: the connection and the sign-in work, nothing of theirs holds
    /// back. A full Drive still waits for its room ([`Schedule::room_made`]): a call that went
    /// through says nothing about the space.
    pub fn worked(&mut self) {
        let room = match self.hold {
            Some(Hold::Room(needed)) => Some((Hold::Room(needed), self.next)),
            Some(Hold::SignIn) | None => None,
        };
        *self = Schedule::default();
        if let Some((hold, next)) = room {
            self.hold = Some(hold);
            self.next = next;
        }
    }

    /// A try went through at `now`: what is still waiting rests a while, so it is never tried in
    /// a loop.
    pub fn rest(&mut self, now: Instant) {
        self.worked();
        self.next = Some(now + FIRST_DELAY);
    }

    /// Nothing that waits can be tried now: not looked at again for a while.
    pub fn idle(&mut self, now: Instant) {
        self.next = self.next.max(Some(now + FIRST_DELAY));
    }

    /// Drive has the room again.
    pub fn room_made(&mut self) {
        if matches!(self.hold, Some(Hold::Room(_))) {
            self.hold = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::{
        of_one_game, wait_after, Due, Schedule, Stuck, Wait, FIRST_DELAY, MAX_DELAY, ROOM_CHECK,
        STUCK_MAX,
    };
    use crate::SyncError;

    const SECOND: Duration = Duration::from_secs(1);

    #[test]
    fn a_lost_connection_waits_longer_each_time_up_to_the_cap() {
        let start = Instant::now();
        let mut s = Schedule::default();
        assert_eq!(s.due(true, start), Due::Try);
        let mut now = start;
        let mut wait = FIRST_DELAY;
        for _ in 0..8 {
            s.failed(Wait::Backoff, now);
            assert_eq!(s.due(true, now + wait - SECOND), Due::No);
            assert_eq!(s.due(true, now + wait), Due::Try);
            now += wait;
            wait = (wait * 2).min(MAX_DELAY);
        }
        assert_eq!(wait, MAX_DELAY);
    }

    #[test]
    fn a_game_failing_by_itself_waits_up_to_hours_without_being_the_connection() {
        assert!(of_one_game(&SyncError::Request("refused".into())));
        assert!(!of_one_game(&SyncError::Offline("gone".into())));
        assert!(!of_one_game(&SyncError::AccessExpired));
        let mut now = Instant::now();
        let mut s = Stuck::default();
        assert!(s.due(now));
        let mut wait = FIRST_DELAY;
        for _ in 0..12 {
            s.failed(now);
            assert!(!s.due(now + wait - SECOND));
            assert!(s.due(now + wait));
            now += wait;
            wait = (wait * 2).min(STUCK_MAX);
        }
        assert_eq!(wait, STUCK_MAX);
    }

    #[test]
    fn a_network_coming_back_is_tried_at_once() {
        let now = Instant::now();
        let mut s = Schedule::default();
        s.failed(Wait::Backoff, now);
        assert_eq!(s.due(false, now), Due::No);
        assert_eq!(s.due(true, now + SECOND), Due::Try);
    }

    #[test]
    fn an_expired_access_waits_for_something_to_go_through() {
        let now = Instant::now();
        let mut s = Schedule::default();
        s.failed(wait_after(&SyncError::AccessExpired), now);
        assert_eq!(s.due(true, now + MAX_DELAY * 100), Due::No);
        // Another failure, or the network coming back, does not lift it.
        s.failed(Wait::Backoff, now);
        assert_eq!(s.due(false, now), Due::No);
        assert_eq!(s.due(true, now + MAX_DELAY * 100), Due::No);
        s.worked();
        assert_eq!(s.due(true, now), Due::Try);
    }

    #[test]
    fn a_full_drive_is_asked_for_room_not_uploaded_to() {
        let now = Instant::now();
        let mut s = Schedule::default();
        let full = SyncError::QuotaFull {
            needed: 9,
            available: 0,
        };
        s.failed(wait_after(&full), now);
        assert_eq!(s.due(true, now + ROOM_CHECK - SECOND), Due::No);
        assert_eq!(s.due(true, now + ROOM_CHECK), Due::Room(9));
        s.room_made();
        assert_eq!(s.due(true, now + ROOM_CHECK), Due::Try);
    }

    #[test]
    fn a_call_that_goes_through_does_not_say_there_is_room() {
        let now = Instant::now();
        let mut s = Schedule::default();
        s.failed(Wait::Room { needed: 9 }, now);
        s.worked();
        assert_eq!(s.due(true, now + ROOM_CHECK - SECOND), Due::No);
        assert_eq!(s.due(true, now + ROOM_CHECK), Due::Room(9));
    }

    #[test]
    fn a_stop_by_the_user_is_not_a_failure_and_a_try_that_worked_rests() {
        let now = Instant::now();
        let mut s = Schedule::default();
        s.failed(wait_after(&SyncError::Cancelled), now);
        assert_eq!(s.due(true, now), Due::Try);
        s.rest(now);
        assert_eq!(s.due(true, now + SECOND), Due::No);
        assert_eq!(s.due(true, now + FIRST_DELAY), Due::Try);
    }
}
