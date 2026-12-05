//! EmuDome updating itself: Tauri's updater plugin on the desktop (Trello #44), Google Play's
//! In-App Updates on Android (Trello #209, flexible flow).
//!
//! **Desktop.** The update key and the manifest's address are **build-time values**, like the
//! Google client id: `EMUDOME_UPDATER_PUBKEY` (the public half of the key the owner signs
//! releases with, made with `pnpm tauri signer generate` outside the repository;
//! docs/release.md) and, optionally, `EMUDOME_UPDATER_ENDPOINT` (default: [`DEFAULT_ENDPOINT`],
//! the `latest.json` of the newest GitHub release that is not a pre-release). A build without
//! the key cannot update itself ([`CONFIGURED`] false): the plugin is not even registered, and
//! the interface shows `general.updates` disabled with the reason. The private key never enters
//! the repository nor the app: only the release build's environment has it
//! (`TAURI_SIGNING_PRIVATE_KEY`). The plugin reads `plugins.updater` of `tauri.conf.json`, which
//! holds an empty `pubkey`: the key given here at build time takes its place.
//!
//! **Android.** `UpdateBridge.kt` (the Gradle library in `android/`) asks Google Play
//! (`com.google.android.play:app-update`, under the additional permission in README.md
//! «License»): the check is `appUpdateInfo`, the download Play's flexible flow (Play asks the
//! user first, in its own sheet, then downloads in the background), the install
//! `completeUpdate()`, which restarts the app. Play's answers are read in `play_update.rs`. An
//! app not installed from Google Play (a debug build put on with adb) answers
//! [`UpdateError::Unavailable`] at the first check: the interface then shows the rows disabled,
//! with no error.
//!
//! Every function blocks (the network, the user on Play's sheet): call them off the main
//! thread.

/// The update manifest by default: the newest GitHub release of the repository that is not a
/// pre-release (the cores' own releases are pre-releases, so they never show here).
pub const DEFAULT_ENDPOINT: &str =
    "https://github.com/DomenghiniStefano/emu-dome/releases/latest/download/latest.json";

/// Why an update step failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UpdateError {
    /// This build cannot update itself: no key (desktop), or not installed from Google Play
    /// (Android).
    Unavailable,
    /// Android: the user said no on Google Play's own question, or stopped the download. Not a
    /// failure.
    Declined,
    /// Android: Google Play does not allow the download or the install in the device's state now
    /// (low battery, low storage).
    NotAllowed,
    /// Android: Google Play did not install the downloaded version (`String`: what it said, for
    /// the log).
    NotInstalled(String),
    /// The step failed (`String`: the plugin's or Play's message, English, for the logs).
    Failed(String),
}

/// How far a version found has got on this device.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FoundStage {
    /// Not downloaded yet.
    New,
    /// Its download is already under way (Android: accepted in an earlier run).
    Downloading,
    /// Downloaded already (Android: in an earlier run): ready to install.
    Downloaded,
}

#[cfg(not(target_os = "android"))]
mod imp {
    use tauri_plugin_updater::UpdaterExt;

    use super::{FoundStage, UpdateError, DEFAULT_ENDPOINT};

    const PUBKEY: Option<&str> = option_env!("EMUDOME_UPDATER_PUBKEY");
    const ENDPOINT: Option<&str> = option_env!("EMUDOME_UPDATER_ENDPOINT");

    pub const CONFIGURED: bool = match PUBKEY {
        Some(key) => !key.is_empty(),
        None => false,
    };

    pub const STORE_ASKS_FIRST: bool = false;

    pub fn with_updater<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
        match PUBKEY.filter(|k| !k.is_empty()) {
            Some(key) => builder.plugin(tauri_plugin_updater::Builder::new().pubkey(key).build()),
            None => builder,
        }
    }

    pub struct Found(tauri_plugin_updater::Update);

    impl Found {
        pub fn version(&self) -> &str {
            &self.0.version
        }

        pub fn stage(&self) -> FoundStage {
            FoundStage::New
        }
    }

    pub struct Downloaded(Vec<u8>);

    fn failed(e: impl std::fmt::Display) -> UpdateError {
        UpdateError::Failed(e.to_string())
    }

    pub fn check(app: &tauri::AppHandle) -> Result<Option<Found>, UpdateError> {
        if !CONFIGURED {
            return Err(UpdateError::Unavailable);
        }
        let endpoint = ENDPOINT.unwrap_or(DEFAULT_ENDPOINT);
        let url = endpoint.parse().map_err(failed)?;
        let updater = app
            .updater_builder()
            .endpoints(vec![url])
            .map_err(failed)?
            .build()
            .map_err(failed)?;
        tauri::async_runtime::block_on(updater.check())
            .map(|found| found.map(Found))
            .map_err(failed)
    }

    pub fn download(found: &Found) -> Result<Downloaded, UpdateError> {
        // The plugin checks the signature against the key before it answers.
        tauri::async_runtime::block_on(found.0.download(|_, _| {}, || {}))
            .map(Downloaded)
            .map_err(failed)
    }

    pub fn install(
        app: &tauri::AppHandle,
        found: &Found,
        bytes: &Downloaded,
    ) -> Result<(), UpdateError> {
        // Windows: starts the NSIS installer (passive, it restarts EmuDome) and exits here.
        found.0.install(&bytes.0).map_err(failed)?;
        // Linux (the AppImage replaced in place): start the new version.
        app.restart()
    }
}

#[cfg(target_os = "android")]
mod imp {
    use jni::objects::{JLongArray, JValue};

    use super::{FoundStage, UpdateError};
    use crate::android::with_update;
    use crate::play_update::{self, Download, PlayFound};

    pub const CONFIGURED: bool = true;

    pub const STORE_ASKS_FIRST: bool = true;

    pub fn with_updater<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
        builder
    }

    pub struct Found(PlayFound);

    impl Found {
        pub fn version(&self) -> &str {
            &self.0.version
        }

        pub fn stage(&self) -> FoundStage {
            self.0.stage
        }
    }

    pub struct Downloaded;

    /// Calls `UpdateBridge.<method>(activity)`, which answers a `long[]`.
    fn call_longs(method: &str) -> Result<Vec<i64>, UpdateError> {
        with_update(&format!("update {method}"), |env, activity, class| {
            let array = JLongArray::from(
                env.call_static_method(
                    class,
                    method,
                    "(Landroid/app/Activity;)[J",
                    &[JValue::Object(activity)],
                )?
                .l()?,
            );
            let len = usize::try_from(env.get_array_length(&array)?).unwrap_or(0);
            let mut values = vec![0_i64; len];
            env.get_long_array_region(&array, 0, &mut values)?;
            env.delete_local_ref(array)?;
            Ok(values)
        })
        .map_err(|e| {
            // The bridge could not be reached at all (not attached, the class not loaded).
            log::warn!("{e}");
            UpdateError::Failed(e)
        })
    }

    /// How long the first check waits for the activity's bridges (attached on the UI thread
    /// while the app starts, `android::attach_system`).
    const ATTACH_WAIT: std::time::Duration = std::time::Duration::from_secs(30);

    pub fn check(_app: &tauri::AppHandle) -> Result<Option<Found>, UpdateError> {
        crate::android::wait_attached(ATTACH_WAIT);
        let answer = call_longs("check")?;
        log::info!("update check: Google Play answered {answer:?}");
        let installed = play_update::installed_code().ok_or_else(|| {
            UpdateError::Failed(format!(
                "check: this build's version {} has no versionCode",
                env!("CARGO_PKG_VERSION")
            ))
        })?;
        play_update::check(&answer, installed).map(|found| found.map(Found))
    }

    pub fn download(_found: &Found) -> Result<Downloaded, UpdateError> {
        // Trello #215: the update is taken in Google Play's own page, not in the app. The page
        // opens and EmuDome is in the background while Play installs; `Declined` puts the offer
        // back, as a «no» on Play's sheet did.
        let opened = with_update("update open store", |env, activity, class| {
            env.call_static_method(
                class,
                "openStore",
                "(Landroid/app/Activity;)Z",
                &[JValue::Object(activity)],
            )?
            .z()
        })
        .map_err(|e| {
            log::warn!("{e}");
            UpdateError::Failed(e)
        })?;
        if opened {
            log::info!("update: Google Play's page of EmuDome opened, the user updates there");
            return Err(UpdateError::Declined);
        }
        let answer = call_longs("download")?;
        log::info!("update download: Google Play answered {answer:?}");
        match play_update::downloaded(&answer)? {
            Download::Done => Ok(Downloaded),
            Download::Declined => Err(UpdateError::Declined),
        }
    }

    pub fn install(
        _app: &tauri::AppHandle,
        _found: &Found,
        _bytes: &Downloaded,
    ) -> Result<(), UpdateError> {
        let answer = with_update("update complete", |env, activity, class| {
            env.call_static_method(
                class,
                "complete",
                "(Landroid/app/Activity;)J",
                &[JValue::Object(activity)],
            )?
            .j()
        })
        .map_err(|e| {
            log::warn!("{e}");
            UpdateError::NotInstalled(e)
        })?;
        log::info!("update complete: Google Play answered {answer}");
        play_update::completed(answer)
    }
}

/// Whether this build can update itself: the desktop built with `EMUDOME_UPDATER_PUBKEY`, and
/// Android (where the first check may still answer [`UpdateError::Unavailable`]).
pub const CONFIGURED: bool = imp::CONFIGURED;

/// Whether the store asks the user itself before any download (Google Play's sheet, Android):
/// then `general.updates` = auto cannot download by itself (`UpdateFlow::with_store_consent`).
pub const STORE_ASKS_FIRST: bool = imp::STORE_ASKS_FIRST;

/// Registers the updater plugin on `builder` when this build can update itself.
pub fn with_updater<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    imp::with_updater(builder)
}

/// A newer version the release server announced.
pub struct FoundUpdate(imp::Found);

impl FoundUpdate {
    /// Its version, as the release names it (`0.0.2`).
    pub fn version(&self) -> &str {
        self.0.version()
    }

    /// How far it has got: always [`FoundStage::New`] on the desktop.
    pub fn stage(&self) -> FoundStage {
        self.0.stage()
    }
}

/// A newer version downloaded: its signature checked against the build's key (desktop), or
/// downloaded by Google Play (Android).
pub struct DownloadedUpdate(imp::Downloaded);

/// Asks the release server (Android: Google Play) whether a version newer than this one exists.
pub fn check_update(app: &tauri::AppHandle) -> Result<Option<FoundUpdate>, UpdateError> {
    imp::check(app).map(|found| found.map(FoundUpdate))
}

/// Downloads `found` and checks its signature; nothing is installed. Android: Google Play asks
/// the user first ([`UpdateError::Declined`] when they say no), then downloads; this waits for
/// the end.
pub fn download_update(found: &FoundUpdate) -> Result<DownloadedUpdate, UpdateError> {
    imp::download(&found.0).map(DownloadedUpdate)
}

/// Installs a downloaded update and restarts into it: on Windows the installer takes over and
/// this process exits; on Linux the new version starts; on Android Google Play installs it and
/// restarts the app. Returns only when it failed (Android: may return `Ok` just before the
/// restart). The caller closes the open game first: nothing here waits for its saves.
pub fn install_update(
    app: &tauri::AppHandle,
    found: &FoundUpdate,
    bytes: &DownloadedUpdate,
) -> Result<(), UpdateError> {
    imp::install(app, &found.0, &bytes.0)
}
