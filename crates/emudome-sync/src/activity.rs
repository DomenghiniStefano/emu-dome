//! What a run has for the Cloud's «Attività»: what moved, and whether the sync went through. The
//! service tells it to the closure the app hands in
//! ([`crate::service::CloudService::with_activity`]); the app records it in the notification
//! centre, which makes one line of an outage.

use std::sync::Arc;

use emudome_core::notifications::SyncProblem;
use emudome_core::GameKey;

use crate::SyncError;

/// One thing a run did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Activity {
    /// A game's saves moved: `uploaded` files went up, `downloaded` came down.
    Saves {
        game: GameKey,
        title: String,
        uploaded: u32,
        downloaded: u32,
    },
    /// The settings' files moved.
    Settings { uploaded: u32, downloaded: u32 },
    /// A sync did not go through. Told at every try: the app's store drops the repeats.
    Failed(SyncProblem),
    /// Drive answered and a run went through: the next failure is news again.
    Worked,
}

/// Where the activity goes.
pub type Record = Arc<dyn Fn(Activity) + Send + Sync>;

/// What `e` is to the user; `None`: not a failure (stopped by the user, or a save that changed
/// while it was sent, which stays pending and is sent again).
pub fn problem_of(e: &SyncError) -> Option<SyncProblem> {
    match e {
        SyncError::Offline(_) | SyncError::TimedOut(_) => Some(SyncProblem::Unreachable),
        SyncError::NotConfigured
        | SyncError::NotSignedIn
        | SyncError::SignInFailed(..)
        | SyncError::SignInUnsupported
        | SyncError::AccessExpired => Some(SyncProblem::SignIn),
        SyncError::QuotaFull { .. } => Some(SyncProblem::DriveFull),
        SyncError::Request(_) | SyncError::NotFound(_) => Some(SyncProblem::Refused),
        SyncError::NoRoom { .. }
        | SyncError::Local(..)
        | SyncError::GameUnreadable { .. }
        | SyncError::IndexReadFailed(..)
        | SyncError::Credentials(_) => Some(SyncProblem::Device),
        SyncError::Cancelled | SyncError::ChangedWhileSending | SyncError::GameOpen => None,
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::notifications::SyncProblem;

    use super::problem_of;
    use crate::SyncError;

    #[test]
    fn a_stop_is_no_failure_and_every_failure_has_its_words() {
        assert_eq!(problem_of(&SyncError::Cancelled), None);
        assert_eq!(
            problem_of(&SyncError::TimedOut("the folders".into())),
            Some(SyncProblem::Unreachable)
        );
        assert_eq!(
            problem_of(&SyncError::AccessExpired),
            Some(SyncProblem::SignIn)
        );
        let full = SyncError::QuotaFull {
            needed: 1,
            available: 0,
        };
        assert_eq!(problem_of(&full), Some(SyncProblem::DriveFull));
    }
}
