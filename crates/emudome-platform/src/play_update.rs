//! Google Play In-App Updates' answers (Trello #209), as `UpdateBridge.kt` hands them over to
//! `updater.rs` on Android: plain numbers (Play's own codes), read here in pure code so that the
//! reading is tested on every system.
//!
//! - [`check`]: `UpdateBridge.check`'s `[error, availability, installStatus, versionCode,
//!   flexibleAllowed]` as a version found (new, downloading, downloaded) or none;
//! - [`downloaded`]: `UpdateBridge.download`'s `[error, outcome, installErrorCode]`;
//! - [`completed`]: `UpdateBridge.complete`'s error code;
//! - [`version_name`]: Play gives the new version as its versionCode only; EmuDome's versionCode
//!   is `major * 1000000 + minor * 1000 + patch` (`scripts/versions.mjs`), read back as
//!   `x.y.z` for X06.
//!
//! Play's codes are the constants of `com.google.android.play:app-update` 2.1.0
//! (`InstallErrorCode`, `UpdateAvailability`, `InstallStatus`), read from its classes.
#![cfg_attr(
    not(target_os = "android"),
    allow(
        dead_code,
        reason = "used by updater.rs on Android; tested on every system"
    )
)]

use crate::updater::{FoundStage, UpdateError};

// `InstallErrorCode`.
const NO_ERROR: i64 = 0;
const ERROR_API_NOT_AVAILABLE: i64 = -3;
const ERROR_INSTALL_UNAVAILABLE: i64 = -5;
const ERROR_INSTALL_NOT_ALLOWED: i64 = -6;
const ERROR_PLAY_STORE_NOT_FOUND: i64 = -9;
const ERROR_APP_NOT_OWNED: i64 = -10;
/// `UpdateBridge.OTHER_FAILURE`: not Play's: an exception that was not an `InstallException`, or
/// no answer in time (the bridge logs which).
pub(crate) const OTHER_FAILURE: i64 = -1000;

// `UpdateAvailability`.
const UPDATE_NOT_AVAILABLE: i64 = 1;
const UPDATE_AVAILABLE: i64 = 2;
const DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS: i64 = 3;

// `InstallStatus`.
const PENDING: i64 = 1;
const DOWNLOADING: i64 = 2;
const DOWNLOADED: i64 = 11;

// `UpdateBridge.download`'s outcomes.
const OUTCOME_DOWNLOADED: i64 = 0;
const OUTCOME_DECLINED: i64 = 1;
const OUTCOME_FAILED: i64 = 2;
const OUTCOME_NONE: i64 = 3;

/// A failure of `step` with Play's error code `error` (never [`NO_ERROR`]).
fn failure(step: &str, error: i64) -> UpdateError {
    match error {
        // Not installed from Google Play (a debug build put on with adb, another store), no Play
        // Store, or Play does not offer updates to this user or device: nothing to say to the
        // user, the rows show that this version does not update itself.
        ERROR_API_NOT_AVAILABLE
        | ERROR_APP_NOT_OWNED
        | ERROR_PLAY_STORE_NOT_FOUND
        | ERROR_INSTALL_UNAVAILABLE => UpdateError::Unavailable,
        // The device's state (battery, storage) does not allow it now.
        ERROR_INSTALL_NOT_ALLOWED => UpdateError::NotAllowed,
        OTHER_FAILURE => UpdateError::Failed(format!("{step}: failed (the bridge logged why)")),
        other => UpdateError::Failed(format!("{step}: Google Play error {other}")),
    }
}

/// A version Play offers: its name and how far it got on this device.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct PlayFound {
    pub version: String,
    pub stage: FoundStage,
}

/// `UpdateBridge.check`'s answer, for the build whose versionCode is `installed`. A version that
/// is not newer than `installed` is never found, whatever Play says of it (Trello #215): just
/// after Play installed an update and restarted the app, it may still report that very version
/// «in progress» or «downloaded», and taking it up would ask Play to install the running version
/// again.
pub(crate) fn check(answer: &[i64], installed: i64) -> Result<Option<PlayFound>, UpdateError> {
    let [error, availability, status, code, flexible] = *answer else {
        return Err(UpdateError::Failed(format!(
            "check: {} values in the answer, 5 expected",
            answer.len()
        )));
    };
    if error != NO_ERROR {
        return Err(failure("check", error));
    }
    let version = version_name(code);
    let known = matches!(
        availability,
        UPDATE_NOT_AVAILABLE | UPDATE_AVAILABLE | DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
    );
    if known && code <= installed {
        if availability != UPDATE_NOT_AVAILABLE {
            log::info!(
                "update: Google Play reports {version} (availability {availability}, status \
                 {status}), not newer than this build: nothing to install"
            );
        }
        return Ok(None);
    }
    // A download already under way or done (accepted in an earlier run, the process killed
    // meanwhile) comes before the availability, which Play may report as «in progress».
    let stage = match (status, availability) {
        (DOWNLOADED, _) => FoundStage::Downloaded,
        (PENDING | DOWNLOADING, _) | (_, DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) => {
            FoundStage::Downloading
        }
        (_, UPDATE_AVAILABLE) if flexible != 0 => FoundStage::New,
        (_, UPDATE_AVAILABLE) => {
            // Only an immediate update is allowed (Play decides it from the release's
            // priority): EmuDome offers the flexible one only, so nothing for now.
            log::info!("update: Google Play allows no flexible update of {version}");
            return Ok(None);
        }
        (_, UPDATE_NOT_AVAILABLE) => return Ok(None),
        (_, other) => {
            // `UNKNOWN` (0): Play could not tell.
            log::info!("update: Google Play's availability is {other}");
            return Err(UpdateError::Failed(format!("check: availability {other}")));
        }
    };
    Ok(Some(PlayFound { version, stage }))
}

/// What came of `UpdateBridge.download`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Download {
    Done,
    /// The user said no on Play's own question, or stopped the download.
    Declined,
}

/// `UpdateBridge.download`'s answer.
pub(crate) fn downloaded(answer: &[i64]) -> Result<Download, UpdateError> {
    let [error, outcome, install_error] = *answer else {
        return Err(UpdateError::Failed(format!(
            "download: {} values in the answer, 3 expected",
            answer.len()
        )));
    };
    if error != NO_ERROR {
        return Err(failure("download", error));
    }
    match outcome {
        OUTCOME_DOWNLOADED => Ok(Download::Done),
        OUTCOME_DECLINED => Ok(Download::Declined),
        OUTCOME_FAILED if install_error != NO_ERROR => Err(failure("download", install_error)),
        OUTCOME_FAILED => Err(UpdateError::Failed("download: failed".into())),
        OUTCOME_NONE => Err(UpdateError::Failed(
            "download: Google Play offers no update any more".into(),
        )),
        other => Err(UpdateError::Failed(format!(
            "download: unknown outcome {other}"
        ))),
    }
}

/// `UpdateBridge.complete`'s answer: Play was asked to install (the app restarts).
pub(crate) fn completed(error: i64) -> Result<(), UpdateError> {
    if error == NO_ERROR {
        Ok(())
    } else {
        Err(match failure("install", error) {
            UpdateError::Failed(detail) => UpdateError::NotInstalled(detail),
            kept @ (UpdateError::Unavailable
            | UpdateError::Declined
            | UpdateError::NotAllowed
            | UpdateError::NotInstalled(_)) => kept,
        })
    }
}

/// The versionCode of an EmuDome version `x.y.z` (`scripts/versions.mjs`); `None` for anything
/// else, or a part past 999.
pub(crate) fn version_code(version: &str) -> Option<i64> {
    let parts: Vec<i64> = version
        .split('.')
        .map(|p| p.parse::<i64>().ok().filter(|n| (0..1000).contains(n)))
        .collect::<Option<_>>()?;
    let [major, minor, patch] = parts[..] else {
        return None;
    };
    Some(major * 1_000_000 + minor * 1000 + patch)
}

/// The versionCode of this build (the workspace's version, which every crate inherits).
pub(crate) fn installed_code() -> Option<i64> {
    version_code(env!("CARGO_PKG_VERSION"))
}

/// The version name of an EmuDome versionCode (`major * 1000000 + minor * 1000 + patch`).
pub(crate) fn version_name(code: i64) -> String {
    if code < 0 {
        return code.to_string();
    }
    format!(
        "{}.{}.{}",
        code / 1_000_000,
        code / 1000 % 1000,
        code % 1000
    )
}

#[cfg(test)]
mod tests {
    use super::{
        check, completed, downloaded, installed_code, version_code, version_name, Download,
        PlayFound,
    };
    use crate::updater::{FoundStage, UpdateError};

    /// The versionCode of the build running in these tests (0.0.14).
    const INSTALLED: i64 = 14;

    #[test]
    fn the_version_code_reads_back_as_the_version() {
        assert_eq!(version_name(14), "0.0.14");
        assert_eq!(version_name(1_000_000), "1.0.0");
        assert_eq!(version_name(2_003_045), "2.3.45");
        assert_eq!(version_name(999_999), "0.999.999");
    }

    fn found(version: &str, stage: FoundStage) -> Result<Option<PlayFound>, UpdateError> {
        Ok(Some(PlayFound {
            version: version.into(),
            stage,
        }))
    }

    #[test]
    fn a_version_reads_as_its_version_code() {
        assert_eq!(version_code("0.0.17"), Some(17));
        assert_eq!(version_code("1.0.0"), Some(1_000_000));
        assert_eq!(version_code("2.3.45"), Some(2_003_045));
        assert_eq!(version_code("1.2"), None);
        assert_eq!(version_code("1.2.x"), None);
        assert_eq!(
            version_code("1.1000.0"),
            None,
            "a part past 999 has no code"
        );
        assert!(
            installed_code().is_some(),
            "the workspace version reads as a code"
        );
    }

    #[test]
    fn the_installed_version_or_an_older_one_is_never_found() {
        // Trello #215: just after Play installed 0.0.14 and restarted the app, Play may still
        // report the update «in progress» or «downloaded» for that same versionCode. Taking it
        // up would ask Play to install the running version again.
        for answer in [
            [0, 3, 11, 14, 0],
            [0, 3, 2, 14, 1],
            [0, 2, 1, 14, 1],
            [0, 3, 0, 14, 0],
            [0, 2, 0, 14, 1],
            [0, 2, 0, 13, 1],
            [0, 3, 11, 13, 0],
        ] {
            assert_eq!(check(&answer, INSTALLED), Ok(None), "{answer:?}");
        }
    }

    #[test]
    fn a_flexible_update_is_found() {
        // error, availability AVAILABLE, status UNKNOWN, code, flexible allowed.
        assert_eq!(
            check(&[0, 2, 0, 15, 1], INSTALLED),
            found("0.0.15", FoundStage::New)
        );
        assert_eq!(check(&[0, 1, 0, 14, 0], INSTALLED), Ok(None), "up to date");
        assert_eq!(
            check(&[0, 2, 0, 15, 0], INSTALLED),
            Ok(None),
            "only an immediate update: not offered"
        );
    }

    #[test]
    fn a_download_already_running_or_done_is_resumed() {
        assert_eq!(
            check(&[0, 3, 2, 15, 1], INSTALLED),
            found("0.0.15", FoundStage::Downloading)
        );
        assert_eq!(
            check(&[0, 2, 1, 15, 1], INSTALLED),
            found("0.0.15", FoundStage::Downloading)
        );
        assert_eq!(
            check(&[0, 3, 11, 15, 0], INSTALLED),
            found("0.0.15", FoundStage::Downloaded)
        );
    }

    #[test]
    fn not_installed_from_play_is_unavailable_not_an_error() {
        for code in [-3, -5, -9, -10] {
            assert_eq!(
                check(&[code, 0, 0, 0, 0], INSTALLED),
                Err(UpdateError::Unavailable)
            );
            assert_eq!(downloaded(&[code, 0, 0]), Err(UpdateError::Unavailable));
            assert_eq!(completed(code), Err(UpdateError::Unavailable));
        }
    }

    #[test]
    fn the_device_state_is_told_apart() {
        assert_eq!(
            check(&[-6, 0, 0, 0, 0], INSTALLED),
            Err(UpdateError::NotAllowed)
        );
        assert_eq!(downloaded(&[0, 2, -6]), Err(UpdateError::NotAllowed));
        assert_eq!(completed(-6), Err(UpdateError::NotAllowed));
    }

    #[test]
    fn other_failures_are_failures_of_their_step() {
        assert!(matches!(
            check(&[-100, 0, 0, 0, 0], INSTALLED),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(
            check(&[-1000, 0, 0, 0, 0], INSTALLED),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(
            check(&[0, 0, 0, 0, 0], INSTALLED),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(
            check(&[0, 2], INSTALLED),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(
            downloaded(&[0, 2, 0]),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(
            downloaded(&[0, 3, 0]),
            Err(UpdateError::Failed(_))
        ));
        assert!(matches!(completed(-7), Err(UpdateError::NotInstalled(_))));
        assert!(matches!(
            completed(-1000),
            Err(UpdateError::NotInstalled(_))
        ));
    }

    #[test]
    fn a_download_ends_done_or_declined() {
        assert_eq!(downloaded(&[0, 0, 0]), Ok(Download::Done));
        assert_eq!(downloaded(&[0, 1, 0]), Ok(Download::Declined));
        assert_eq!(completed(0), Ok(()));
    }
}
