//! Google Drive sync (Trello #20; the decision: docs/decisions.md, «Product»; the plan:
//! docs/feasibility.md, «Google Drive sync»).
//!
//! Everything here is independent of the operating system; what is not (opening the system
//! browser, the system's credential store, Android's sign-in) is in `emudome-platform`, handed
//! in through small traits ([`auth::SecretStore`]) or closures.
//!
//! - [`oauth`], [`loopback`], [`auth`]: the installed-app sign-in (system browser, loopback
//!   redirect on `127.0.0.1:<random port>`, PKCE S256, scope `drive.file` only), the refresh
//!   token kept in the credential store, access tokens refreshed in memory.
//! - [`http`]: the one HTTP client (reqwest, rustls with ring, the system's root certificates).
//! - [`drive`]: Drive as the sync sees it ([`drive::DriveApi`]), over REST v3
//!   ([`drive::rest::RestDrive`]: multipart uploads for small files, resumable ones in chunks
//!   for big files) and in memory for the tests ([`drive::fake::FakeDrive`]).
//! - [`index`]: what this device last synced (`<app data>/sync/index.json`), the base of every
//!   decision.
//! - [`root`]: EmuDome's folder on Drive, found by its tag wherever the user put it, the name the
//!   user chose, the older versions' `EmuDome` adopted where it is.
//! - [`layout`]: the folders under it, named for the user (consoles, game titles) and found by
//!   their `appProperties`; the older versions' layout adopted in place.
//! - [`decide`]: the conflict rule, a pure function of three checksums.
//! - [`marker`]: «in use on <device>», a pure decision on a heartbeat.
//! - [`sync`]: the Drive layout, the plan of a folder (a game's saves, the settings) and its
//!   execution: pull before launch, push after exit, conflicts kept both ways.
//! - [`service`]: the sync as the app runs it (#31): the game flow's pull, heartbeat and push,
//!   the pending pushes, «Sincronizza ora», the games on Drive, the devices, the conflicts'
//!   answers, the activity, and every DTO of the Cloud screens.
//! - [`retry`]: when what could not go to Drive is tried again, a pure schedule.
//! - [`activity`]: what a run has for the Cloud's «Attività» (what moved, a failure).
//! - [`notices`]: the system notifications of the saves going up (#195), a pure decision on the
//!   pushes' starts, progress and ends.

pub mod activity;
pub mod auth;
pub mod decide;
pub mod drive;
mod error;
pub mod http;
pub mod index;
pub mod layout;
pub mod loopback;
pub mod marker;
pub mod notices;
pub mod oauth;
pub mod retry;
pub mod root;
pub mod service;
pub mod sync;
pub mod time;

#[cfg(test)]
mod test_http;

pub use error::SyncError;
