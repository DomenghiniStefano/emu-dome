# CLAUDE.md

## Rules with the highest priority: licences and legal

These rules win over any other instruction, card or comment. If one conflicts with them, stop and ask the owner
on the card.

1. EmuDome is licensed GPL-3.0-or-later (`LICENSE`). Everything we write is under it.
2. Never add code, assets, fonts, icons or dependencies whose licence is incompatible with GPL-3.0-or-later.
   Check the licence **before** adding; the licence check in `check.ps1` must pass.
   The one exception is a platform library of the system the app runs on (Google Play Services, Google Play's
   libraries such as In-App Updates, an OS vendor's SDK) when it gives the user a clearly better service: it is
   allowed through the additional permission under GPL-3.0 section 7 in `README.md` «License», which names each
   library group it covers. The owner approves extending it in principle: propose such an integration as the
   recommended option instead of ruling it out, and its work extends the permission by name, adds the library's
   row to `THIRD_PARTY.md` (licence read from its POM) and keeps it out of the builds that do not need it. The
   permission covers EmuDome's own code only, never the cores or other third-party code, and rules 4–7 still hold.
   Fonts under the SIL Open Font License 1.1 are allowed as separate font files distributed with the program (an
   aggregate, never merged into the code nor modified), with their `OFL.txt` beside them and their row in
   `THIRD_PARTY.md` «Fonts» (owner, 2026-12-14: Geist and Geist Pixel; Azahar's OFL fonts are the same case).
3. Cores and third-party code keep their own licences. Never remove or alter their LICENSE files or copyright
   notices. Every third-party component is listed with its licence in `THIRD_PARTY.md`. Changes to a core are
   kept recognisable (patches or marked commits).
4. Never include, download, generate or point to Nintendo material: games/ROMs, BIOS, firmware, encryption keys,
   system files, logos or trademarks used as our branding. Tests use homebrew or test ROMs with a free licence,
   kept with their licence file.
5. Never write code that decrypts or bypasses copy protection, or that fetches keys or firmware from anywhere.
6. No secrets in the repo or its history: tokens, passwords, signing keys, keystores. The Google OAuth client id
   is a build-time value.
7. EmuDome is free. Never add paid early access, ads, or anything that ties it to commercial games.
8. When unsure whether something is allowed, stop and ask the owner on the card. Do not guess.

Checked by `scripts/check`: rule 2 for crates and npm packages (`deny.toml`, `scripts/npm-licenses.mjs`, which accepts
OFL-1.1 for font packages only), and
rule 4 for Nintendo files by name, and for the 3DS key blob and ClCertA in a core build or an installed core
(`scripts/core-forbidden.mjs`, by sha256 fingerprints). Everything else here (cores, fonts, icons, assets, the Android build's Gradle
dependencies and the section 7 permission naming them, `THIRD_PARTY.md` kept up to date, no decryption code, no secrets, no paid features) is held by review.

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**EmuDome**: one emulator for **Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS and Nintendo 3DS**, on
**Windows, Linux and Android** (GB/GBC are first-class consoles, `docs/decisions.md`).
Rust shell with Tauri 2 and a Vue/Vite interface. The emulation cores are interchangeable libretro libraries:

- GB, GBC and GBA: mGBA
- NDS: melonDS DS
- 3DS: Azahar

## Language

- **Code comments and documentation** (this file, `docs/`, `README.md`, script comments and messages, log messages): **English**.
  Names in code (types, functions, variables) in English.
- **User interface**: **never hardcoded**. Every user-facing string lives in the vue-i18n message files
  (`app/src/i18n/`): `en.json` is the default and the fallback, `it.json` the Italian translation (same keys).
  The language follows the OS / browser locale; anything that is not Italian gets English.
- The Rust backend sends **structured data, never sentences**: errors are `ErrorCode` (`crates/emudome-core/src/error.rs`),
  serialized as `{ code, params }`, its TypeScript type generated into `app/src/generated/` (see «The Rust ↔
  TypeScript contract»); events carry codes and values
  (e.g. `emu://gamepad-connected` with `{ name }`). The interface turns them into text in `app/src/i18n/labels.ts`
  (`errorText`, `speedLabel`, `gamepadName`). A new error = a new `ErrorCode` variant, the generated files made
  again (`EMUDOME_BLESS=1 cargo test -p emudome-core contract`) + `errors.<code>` in **both** message files: the
  contract test and `app/src/i18n/parity.test.ts` fail until all three are there. A file or folder that cannot be
  read or created is sent as values, never as the OS's sentence (which holds the path; that goes to the log): its
  name / path and an `IoCause` (`notFound`, `permissionDenied`, `other`, from the `io::ErrorKind`; `IoCause::of_any`
  finds it in an `anyhow` chain), each code with a cause having one text per cause, `errorCauses.<set>.<cause>`:
  the code's own set, or `data`, shared by the codes about a file in EmuDome's own data folder (settings, library,
  notifications, saves, states, screenshots, BIOS copies, the sync index). A failure EmuDome tells apart further
  carries a small `reason` enum (`ImageProblem` for `coverInvalid`, `SignInProblem` for `cloudSignInFailed`), one
  text per value, `errorReasons.<code>.<reason>`; anything else (a loader's, a GPU's, the network's or the
  updater's text) goes to the log where it happens and the code carries no detail at all. `app/src/i18n/causes.ts`
  lists the codes, sets and reasons; parity checks every text and that no `errors.*` message has a `{detail}`.
  `romUnreadable` carries `file` (a document's display name), `path` (a document's URI) and `cause`; G02 shows the
  file name, the cause's text, then the path on a muted line clamped to two.
- Kept file names: `docs/fase0-esito.md` and `docs/combo-tasti.md` keep their Italian names (other documents link to them); their content is English.

## Current state: Phase 1 desktop shell, Phase 2 core work started

Phase 0 (feasibility) is done. On `develop` now: shell and themes (the Navigation: Libreria · Notifiche · Impostazioni
in the phone's bottom bar, Libreria and Impostazioni on the desktop and in TV; Salvataggi and Cloud are pages of
Impostazioni, «Controller e tastiera» an inner place of it), the settings tree, library, game flow with its opening and
closing scenes, the quick menu (a sheet on the phone upright, a side drawer elsewhere), saves, controls, first run, the
«Domì spento» mark (icons and the splash's Domì waking up), rewind and screenshots (keyed by the game, #85), covers
from a screenshot or the user's image framed in «Adatta la copertina» (#85), screen effects (librashader), appearance,
and the melonDS DS core (#45), and 3DS games open on Azahar (#46, first milestone: Vulkan on the app's device, frames
read back to the CPU, encrypted games refused with E10; built by EmuDome from source for Android and Windows with its
patches (`patches/azahar/`: no built-in keys or ClCertA, no OpenSSL / LibreSSL) and packaged in debug and release APKs
(`ship` in `cores.lock`, its Android entry only: the Windows entry is `ship_debug`, for development builds only, a
desktop debug build loads its DLL from `cores/`; the source it builds from and offers is EmuDome's cleaned tarball of
the official one, made by `scripts/azahar-source.mjs`, #268); the 3DS rows shown (`CURRENT_PHASE` 3); no 3DS core in a
desktop package), and the Google Drive sync (#20 backend; #31 wiring: pull before launch, heartbeat, push after exit,
«Sincronizza ora», games on Drive, the `cloud_*` commands and `cloud://` events; Settings' Cloud page with its pages
(«Giochi su Google Drive», «Cosa sincronizzare», «Dispositivi», «Attività»), G03 / G04 / G05 / G14, the games on Drive
listed there, those only on Drive in the library too (tiles in the computer's grid, «Solo su Google Drive» under the
list, the empty library's list; «Scarica» on each; not on TV's shelves), and EmuDome's Drive folder named by the user and found by its tag wherever
it is), and the search everywhere and the notification centre (the bell's panel in the desktop's top bar, the Notifiche
root of the phone's bottom bar, none in TV; #32, X01–X03; #386: like a messaging app, filters Tutte / Da fare / Non
lette with their counts, groups Oggi / Prima, each notice's action, «Segna tutte come lette» and «Elimina le lette» /
«Elimina tutte…» in its head, arriving banners, and a system notification while EmuDome is not in front: a toast on
Windows, on Android a notification with the cover and the action's button, #390, not run on a phone yet), the saves
model (#197: automatic saves EmuDome's own, periodic and in turn, none on a close unless `saves.autoexit`; a game
resumes from its newest save), cheats for mGBA and melonDS DS (#287: a tab in the game details and the quick menu's
«Trucchi» page), the libretro sensor interface fed by `pad.gyro` on the desktop (#272, #273, #275, #396: a controller's
motion, the right stick or the mouse as a tilt; the phone's sensors not yet), the ROM patch backend (#289: IPS, UPS and
BPS in memory; no command or screen calls it yet), the DS lid recorded beside each state (#291), Drive downloads
refused when the disk has no room (#331), and the release plumbing (#44: per-user installer, Linux package targets, the
Android App Bundle, EmuDome updating itself with X06 on the desktop (on Android through Google Play's In-App Updates,
from the bell's update notice, #209), «Novità» from `release-notes.json` (#209), the licences page, the log file and
its export; no release built yet, see `docs/known-gaps.md`). The audit put its findings on Trello (#69–#83, P0 first):
the P0 cards come before any new feature.

Git: `develop` is the integration branch, checked out in the main worktree; work happens on branches in
`C:\Projects\emu-dome.wt\<name>` and is merged into `develop` from the main worktree. Pushing `develop` is allowed.
`stage` takes `develop` (merged, version raised) for a test build on Google Play's internal track, pushed only when
the owner asks for one (its CI uploads it, `.github/workflows/stage.yml`, `docs/release.md` «Test builds»).
No push to `main` (from 1.0.0, the release: `.github/workflows/main.yml` uploads to Play's production after the
owner's approval). **Merge rule**: `./scripts/check.ps1` green on the merge commit itself
(not only on the branch) before `git push` of `develop`; `wip` commits are squashed before merging, never merged as
they are. **Checks on work branches**: only targeted ones while working (the
touched crates' tests and clippy, typecheck, lint, the touched Vitest files), `./scripts/check.ps1 --fast` once at the
end of a branch; the full check runs only on the merge commit into `develop`. No build only to measure or to confirm
something already verified.

Phase 0 answered the architecture question: the native video under a transparent webview holds up. The full test
log, entry by entry, is `docs/fase0-esito.md`; in short:

- **Linux** (virtual X11, mGBA 0.10.2): windowless host 1× ≈ 59.7 FPS, 2× ≈ 120, Max ≈ 900; app in webview mode
  works. Native mode does not (the GTK surface covers the webview).
- **Windows**: native video under the quick menu ok (wgpu picks Vulkan), 59.7 FPS at 1×, audio heard ok,
  controllers ok through SDL3 (Steam Controller, 8BitDo). Last reported open: the window turns transparent in webview mode.
- **Android** (Galaxy A71): `SurfaceView` under the WebView ok, ≈ 59.8 FPS (Vulkan), touch controls,
  surface survives background/resume. Not tested yet: audio quality and delay (the test ROM has a tone and a click for it),
  Android controllers (read through Android's input events since #47, not run on a device yet), landscape layout.
- Since then, on `develop`: L3 controller combos, controller navigation in every menu, the L01 app shell and themes,
  the settings engine (2a).

## Commands

```powershell
./scripts/fetch-cores.ps1 [-Cores mgba,melondsds,azahar|all] [-Build]  # cores pinned by cores.lock into cores/, sha256-checked
                                              # (default: the shipped ones, so not Azahar's Windows entry, `ship_debug`: `-Cores azahar`
                                              # for a development build; sh scripts/fetch-cores.sh [--cores ...] [--build] on Linux);
                                              # mGBA (and Android's melonDS DS, Azahar) come from our releases
                                              # cores-<core>-<commit> (cores.lock built.release), built from source (as
                                              # build-mgba.ps1 / build-melondsds.ps1 / build-azahar.ps1) only if that download
                                              # fails or with -Build
./scripts/fetch-cores-android.ps1 [-Cores ...] [-Abi arm64-v8a] [-Build]  # same, into cores/android/<abi>/ as lib*_libretro_android.so
                                              # (default: also the `ship_debug` ones, packaged in debug APKs only; none today)
./scripts/build-mgba.ps1 [-Platform windows-x86_64|android-arm64-v8a] [-Jobs 2]  # mGBA from the source cores.lock
                                              # pins, installed only if its sha256 is the pinned one (scripts/core-build.mjs:
                                              # VS 2022 Build Tools + the NDK's clang-cl, NDK for Android, git; sh build-mgba.sh)
./scripts/build-melondsds.ps1 [-Jobs 2]          # melonDS DS for Android from the source cores.lock pins, with every
                                              # library its CMake would git-clone pinned there (build.dependencies) and
                                              # fed to CMake offline; 16 KB pages (NDK 27.1, git; sh build-melondsds.sh)
./scripts/build-azahar.ps1 [-Platform android-arm64-v8a|windows-x86_64] [-Jobs 2]  # Azahar (3DS) from EmuDome's cleaned source tarball
                                              # cores.lock pins (the official one with patches/azahar/ applied and the key files
                                              # and LibreSSL removed: downloaded from its release, else made by azahar-source.mjs),
                                              # key blob off; refused if it holds the bytes scripts/core-forbidden.mjs lists
                                              # (Android: NDK 27.1, git, xz; Windows: MSVC cl of the VS 2022 Build Tools, not
                                              # clang-cl, whose 18 the MSVC STL refuses; sh build-azahar.sh)
node scripts/azahar-source.mjs make|verify <file>|--self-test  # the cleaned Azahar source tarball made again from the
                                              # official one (tar sha256 pinned, byte for byte) / checked; --pin for a new pin
node scripts/azahar-notices.mjs write --source <extracted tarball>  # patches/azahar/azahar-bundled-LICENSES.txt:
                                              # the licences of what Azahar compiles in; then its sha256 in cores.lock
./scripts/android-build.ps1 [-Install] [-Release] [-Bundle] [-DryRun]  # the Android APK (arm64-v8a) from a clean
                                              # clone: cores, frontend, Rust, Gradle; prints the APK; -Install = adb
                                              # install -r; -Bundle = the signed AAB for Google Play (a release)
                                              # (sh scripts/android-build.sh [--install] ... on Linux / Git Bash)
node scripts/cores.mjs generate               # after editing cores.lock: cores/SOURCES.md, app/src-tauri/package/*.json
pnpm package:windows                          # installer (from app/): only the cores.lock files, verified (THIRD_PARTY.md)
pnpm package:windows:release                  # the same, signed for the updater (`.sig`): needs the update keys in the
                                              # environment (TAURI_SIGNING_PRIVATE_KEY, EMUDOME_UPDATER_PUBKEY; never in
                                              # the repo); package:linux:release on Linux
node scripts/updater-manifest.mjs write ...   # latest.json of a release (check-env, build <platform>, --self-test)
                                              # releases (tag on main, clean clone, where published, the update key):
                                              # docs/release.md
node scripts/third-party-tables.mjs --write   # after a dependency change (and pnpm install): THIRD_PARTY.md's tables
node scripts/release.mjs internal|production [--version patch|minor|major|x.y.z] [--dry-run]
                                              # a release from develop: version raised and committed, full check,
                                              # develop pushed, then to stage (Play internal test) or main (Play
                                              # production after approval); 0.0.x test builds, 1.0.0 the first;
                                              # refused while release-notes.json has no entry for the new version
node scripts/release-notes.mjs check|whatsnew|--self-test   # release-notes.json (#209): the app's «Novità»
                                              # and Google Play's «What's new» (whatsnew-en-US / -it-IT, written
                                              # by play-release.yml); write the next version's lines before a release
node scripts/versions.mjs [bump|print]       # the version, written only in Cargo.toml's [workspace.package];
                                              # the Android build passes it to Tauri (--config)
git config core.hooksPath scripts/git-hooks   # once per clone: pre-commit runs the fast checks
./scripts/check.ps1                           # EVERY check (scripts/check): run before declaring work done
                                              # same list: `sh scripts/check` (Git Bash, Linux), `pnpm check` (from app/)
./scripts/check.ps1 --fast                    # on a work branch: no Android clippy, cargo test only on the
                                              # packages changed since develop (both said skipped); never for a merge
rustup target add aarch64-linux-android       # once: the Android clippy steps of the check
nvm use                                       # Node from .nvmrc (engines.node in app/package.json; the check stops on another)
cd app; pnpm install                          # frontend dependencies (pnpm only: npm refuses, see docs/decisions.md)
pnpm tauri dev                                # app in development (from app/)
pnpm lint                                     # ESLint (app/eslint.config.js)
pnpm format                                   # Prettier writes; format:check only checks
pnpm typecheck                                # vue-tsc
pnpm test                                     # Vitest (pure functions, primitives, the nav.ts rule)
pnpm dev, then http://localhost:<port>/#kit   # Kit page of the design system (development only)
node scripts/headless/compare-design.mjs <cdp> --design <Kit card or Screens frame> --app <url> --out <png>
                                              # the design beside the app at one size (its header: the options)
node scripts/app-icons.mjs <cdp>              # the desktop and Android icons and the favicon from the mark's SVGs, after
                                              # the mark changes (a headless Chrome already running, its header: the flags)
node scripts/scan-conventions.mjs             # design system conventions (--self-test: each rule on its fixture)
cargo test --workspace
cargo test -p emudome-core settings::         # one module (settings tests live in settings/tests.rs)
cargo test -p emudome-core hotkeys::<name>    # one test
EMUDOME_BLESS=1 cargo test -p emudome-core contract   # write app/src/generated/ again after a DTO / catalogue / ErrorCode
EMUDOME_BLESS=1 cargo test -p emudome contract        # change (PowerShell: $env:EMUDOME_BLESS=1; ...); review, commit
cargo clippy --workspace --all-targets -- -D warnings
cargo clippy --target aarch64-linux-android -p libretro-sys -p emudome-platform -- -D warnings
                                              # Android without the NDK (emudome-core's log shim and the
                                              # whole workspace need its clang: csrc/core_log.c, glslang-sys)
cargo fmt --all
cargo run -p emudome-core --example headless -- <core> tools/test-rom/emudome-test.gba   # windowless core host
                                              # (--release ... --timing 20 --rewind 30: per-frame work p50/p99/max)
cargo run -p emudome --example gamepad_probe  # windowless controller probe on emudome_platform::pads (SDL3 on
                                              # the desktop; app/src-tauri/examples)
cargo run -p emudome-sync --example drive_probe -- status|sign-in [--print-url]|sign-out|list|quota|upload <f>|download <n> <out>
                                              # the real Google sign-in and Drive calls (owner's UAT only: it opens
                                              # the browser, talks to Google, keeps the refresh token in the system's
                                              # credential store; needs EMUDOME_GOOGLE_CLIENT_ID at build time)
```

- On Windows `sh` is not on the PATH that PowerShell and pnpm see, so there use `./scripts/check.ps1`.
- Build speed: with sccache installed, `RUSTC_WRAPPER=sccache` (user environment) shares the compiled dependencies
  between worktrees; each worktree keeps its own `target/` (see below). The dev profile keeps line tables only
  (`debug = true` locally for a debugger session).
- Android build (Trello #76): `./scripts/android-build.ps1` is the one command; its header lists what it needs (JDK 17,
  Android SDK with platform 37 and an NDK, `rustup target add aarch64-linux-android`, pnpm). It runs
  `pnpm tauri android build --apk --split-per-abi --target aarch64 --debug`; the APK is
  `app/src-tauri/gen/android/app/build/outputs/apk/arm64/debug/app-arm64-debug.apk`. On Windows it needs **developer
  mode on** (Settings > System > For developers): the Tauri CLI symlinks `libemudome_app.so` into jniLibs and Windows
  refuses symlinks otherwise ("Creation symbolic link is not allowed"); the script checks it first. Gradle runs
  without a daemon, and with Gradle's configuration cache off (`gen/android/gradle.properties`: the platform library's
  `emudomeCores` task is not cacheable yet).
- The Android project `app/src-tauri/gen/android` is **versioned** (generated once by `pnpm tauri android init`,
  tauri-cli 2.12.4); its `.gitignore` files keep out the build outputs and what tauri-build writes with machine paths
  (`tauri.settings.gradle`, `tauri.build.gradle.kts`, `tauri.properties`, the jniLibs `.so`, generated Kotlin). Do not run
  `tauri android init` again on it: it would overwrite our changes (release signing, launcher icons). On a Tauri
  upgrade, generate into a scratch copy and carry the differences over by hand. The cores and the SurfaceView come
  from `crates/emudome-platform/android` (included by tauri-build), never from the app project's own jniLibs.
- Android release signing: `-Release` / `assembleArm64Release` read `EMUDOME_KEYSTORE` (path of a keystore **outside**
  the repo), `EMUDOME_KEYSTORE_PASSWORD`, `EMUDOME_KEY_ALIAS`, `EMUDOME_KEY_PASSWORD` from the environment
  (`gen/android/app/build.gradle.kts`); without them, or with the keystore inside the repo, the release build stops.
  Never a keystore or a password in the repo (licence rule 6; `scripts/check` refuses keystore files).
- Android check: the whole workspace for `aarch64-linux-android` needs the NDK (`ANDROID_NDK_HOME` / `NDK_HOME`, or
  `ANDROID_HOME/ndk/<version>`): librashader's glslang-sys builds C++ for the target, and emudome-core its libretro
  log shim (`csrc/core_log.c`). Without it the check runs the crates with no C code (libretro-sys, emudome-platform)
  and says the rest is skipped. Linux is checked only by running the check on Linux (WSL).
- `crates/hw-render-spike` is its own workspace (root `exclude`): `cargo run --release --manifest-path
  crates/hw-render-spike/Cargo.toml -- ...`; the checks never build it.
- The SDL3 build needs CMake. If it is not on PATH, set `CMAKE` for that command only (VS Build Tools 2022 ships one).
- Every worktree builds in **its own** cargo target dir (the default `target/` inside it). Never share
  `CARGO_TARGET_DIR` between worktrees: workspace crates get the same artifact names everywhere and cargo can reuse
  another worktree's stale build.
- Environment variables:
  - `EMUDOME_VIDEO=native|webview` forces the video path.
  - `EMUDOME_CORES_DIR` tells where to look for the cores (debug builds only: a release loads only the cores in its
    resource folder, each checked against `cores.lock`'s sha256, `crates/emudome-platform/src/cores.rs`).
  - `EMUDOME_THEME=dark|black|light` forces the theme (otherwise the `general.theme` setting, then the system).
  - `RUST_LOG=debug` for the logs (stderr / logcat, and the log file `<app local data>/logs/emudome.log`, the
    previous run's beside it as `emudome-previous.log`; at 8 MiB it rolls over to `emudome.log.1`; `about.log` exports both).
  - `EMUDOME_UPDATER_PUBKEY` (build time): the public update key; without it the build cannot update itself.
    `EMUDOME_UPDATER_ENDPOINT` (build time, optional): another update manifest (docs/release.md).
  - `EMUDOME_DATA_DIR=<folder>` puts every data file there (saves, settings, library, covers, webview profile) and
    skips the one-time copy of the old identifier's folders: test and bench runs never touch the real data.
- Data folders: Tauri's app data / app local data folders for the identifier `it.domehub.emudome` (`app/src-tauri/src/dirs.rs`).
  The previous identifier was `com.domenghini.emudome` (#90): a desktop build's first start copies those folders once,
  verified, and leaves them in place (`emudome_core::data_move`); a copy that did not finish makes that run use the
  old folders and is tried again. Android data does not carry over (another package's storage).
- The executable accepts a game path as an argument and opens it at startup. On Android: the `game` extra of the
  launch intent, else the `content://` document of «Open with» (`ACTION_VIEW`, octet-stream); the same intent
  arriving while the app runs (`onNewIntent`) opens it through `emu://open-game`, after the close question if a game is
  open. The desktop has no second-instance handling.
- Android: documents and folders through the Storage Access Framework, the back button, the system bars:
  **`docs/android.md`**, read before touching Android storage, input or the system bars.
- Homebrew test ROM: `tools/test-rom/emudome-test.gba`. One box per GBA key (A, B, L, R, Start, Select, the d-pad) that takes its colour while the key is held, a bar along the bottom that grows one column per frame, and a steady 440 Hz tone with a click at every key change (layout: `tools/test-rom/README.md`; checked on mGBA by `crates/emudome-core/tests/input_rom.rs`, `--ignored`).
- Homebrew DS test ROM: `tools/test-rom-nds/emudome-test.nds`. One box per DS key (A, B, X, Y, L, R, Start, Select, the d-pad) and the lid on the top screen, and on the bottom screen a trail that follows the stylus (a lift leaves a gap, a short tap clears it and leaves a dot), and a level bar on the top screen for the microphone (the ARM7 reads the touch controller's AUX input over SPI; `crates/emudome-core/tests/nds_mic_rom.rs`: `blow` and `noise` fill it, `silence` leaves it empty); layout in `tools/test-rom-nds/README.md`, checked on melonDS DS by `crates/emudome-core/tests/nds_input_rom.rs`: `EMUDOME_MELONDS=<path of melondsds_libretro> cargo test -p emudome-core --test nds_input_rom -- --ignored --nocapture` (or the core fetched into `cores/`). Its ARM7 takes the VBlank interrupt, the one melonDS runs Action Replay codes on (a program that never takes it gets no cheat at all): two type-0 codes move the L box, `crates/emudome-core/tests/nds_cheats_rom.rs` (`--test nds_cheats_rom`, same way).
- Homebrew 3DS test ROM: `tools/test-rom-3ds/emudome-test.3dsx`, freestanding ARM11 assembly (no libctru, no devkitPro: raw system calls and `srv:` / `gsp::Gpu` / `hid:USER` / `ir:rst` requests; `build.mjs` links it at the 3DSX loader's addresses and writes the file). One box per 3DS key (A, B, X, Y, L, R, ZL, ZR, Start, Select, the d-pad) and two dials (Circle Pad, C-stick: a ring for the full travel, a dot where the stick is) on the top screen, the stylus trail on the bottom screen as on the DS ROM; layout in `tools/test-rom-3ds/README.md`. Checked on Windows on the real Azahar core (software renderer) by `crates/emudome-core/tests/n3ds_input_rom.rs`: `cargo test -p emudome-core --test n3ds_input_rom -- --ignored --nocapture`, the core from `./scripts/fetch-cores.ps1 -Cores azahar` or `EMUDOME_AZAHAR=<path of azahar_libretro>`.

## Architecture

The module map, crate by crate and folder by folder (what each file holds, its tests, its rules), is
**`docs/architecture.md`**: read the part you touch before changing a module, and keep it current in the same commit.
In short:

```
crates/libretro-sys      libretro API types and constants
crates/emudome-core      the libretro host and everything pure: Session / EmuLoop, video sink, HW render, VFS,
                         screens, touch, input / hotkeys / keyboard, settings engine, library, saves, the
                         notification / news / update stores, BIOS, covers, migrations, the TS contract
crates/emudome-platform  EVERYTHING that depends on the OS or the form factor (window, pickers, pads, content://,
                         updater, credential store, notifications, Android Gradle library with its Kotlin bridges)
crates/emudome-sync      Google Drive sync, no OS code: OAuth, Drive REST, index, root / layout, marker, Syncer,
                         CloudService
app/src-tauri            Tauri shell: wiring, GameSession, commands, events, video (wgpu), audio (cpal), pads,
                         settings / library / cloud / notifications / updates commands, closing, health
app/src                  Vue interface: components/<feature>/, design-system/, composables/, lib/, i18n/,
                         generated/ (from the Rust contract), nav.ts, emu.ts
```

The flows below are in full in `docs/architecture.md` «How the parts work together»: **read the one you touch first.**

- The interface never touches the core: Tauri commands send `Command` to the `Session`, the core runs on its own
  thread; callbacks find their context through the core's slot (`callbacks.rs`); the core logger is C (`csrc/core_log.c`);
  a `need_fullpath` core gets only the path, Android documents served through the VFS.
- The open game is one `GameSession`, its per-game parts `Hooks` started in order, stopped in reverse (`lib.rs`).
- Ending a game: every way out goes through `GameSession::take` / `close` and waits for the exit writes
  (`.sav`, then the state `ExitSave` asks for); saves model #197 (automatic saves in rotation, none on close unless
  `saves.autoexit`, resume from the newest save); Android background = `Command::Flush`; the close flow asks at
  `CLOSE_TIMEOUT`, a close in place (`RunEvent::Exit`) waits while a save write is in progress (`Shared::writing`)
  and lets a hung thread go after `CLOSE_TIMEOUT` with none or `CLOSE_CEILING` in all (`coreNeedsRestart`); the Drive push
  after exit runs in the background, quitting waits `PUSH_GRACE`.
- Writes while the game runs go to the I/O worker (`session/io.rs`), never the emulation thread; rewind on its own thread.
- Video: native (wgpu under a transparent webview) or webview (`emu://frame`); smoothing; screens composed by
  `screens::compose` for both paths and for touch; phone placement from C06; `Shared::frame` is an `Arc` swap.
- tauri, wgpu, librashader pinned with `=` and upgraded together, ending with a native-video smoke test.
- Screen effects (`fx.*`) through librashader, native path only.
- Audio: lock-free SPSC ring to cpal, resampling and fill correction, `audio.lat`, volume curve, dry ring fades.
- Core options from `settings::core_values` (`Live` / `Restart`, `emu://core-restart`).
- Keyboard: raw keys to Rust (`KeyRouter`), only Esc / F8 / F10 / F11 and nav keys stay in the page.
- Controller routing is a pure Rust function (`hotkeys::Router::step`): in game / L3 combos / interface `emu://nav`.
- The library grid and the phone list are windowed (`useCoverWindow.ts`).
- Navigation: `nav.ts`, `useNavScope` / `useNavSection`, spatial steps, scope tree.
- The shell's place is one typed `Route`; toasts and errors through `provide` / `inject`.
- Streamer mode hides paths, folders and the account through `useStreamerMode()`.
- Settings engine (`emudome_core::settings`): one schema, levels Default → Global → Console → Game → Session plus
  per device, value equal to the weaker levels removed, files with `$schema` and migrations, unreadable never overwritten.
- The Rust ↔ TypeScript contract: ts-rs into `app/src/generated/`, `EMUDOME_BLESS=1` to regenerate, parity tests.
- Events: every name a constant of `app/src-tauri/src/events.rs` (`<domain>://<event>`).
- Health: one `ErrorCode` per failing part on `emu://health`.
- Closing with a game open: one pure state machine `close_flow`, carried out by `closing.rs`.
- «Chiudere senza salvare?»: asked when `Stats::unsaved` and `saves.autoexit` off (`closeAsk.ts`).

## Lessons already learned (do not repeat)

- The wgpu surface must be created **on the main thread**: from other threads the Tauri window handle blocks.
  Drawing then continues on a dedicated thread.
- Create the wgpu instance **without a display handle** (`new_without_display_handle_from_env`).
  With Tauri's handle the surface fails with `MismatchingDisplayHandle`.
- On Linux/GTK the native surface **covers** the webview. Webview mode is used there.
- wgpu 30 changed its API compared to the examples around:
  - `queue.present(frame)`
  - `CurrentSurfaceTexture`
  - `color_space` in `SurfaceConfiguration`
  - `Some(&layout)` in `bind_group_layouts`
- cpal 0.18: `build_output_stream` takes the `StreamConfig` by value.
- On Android wgpu's GLES backend wants a display handle even when Vulkan is chosen
  (`CreateSurfaceError ... MissingDisplayHandle`): `ExternalSurface` also implements `HasDisplayHandle`
  (`DisplayHandle::android()`).
- Controllers use SDL3, not gilrs: gilrs' Windows.Gaming.Input backend reads buttons only while a window of the
  process has the focus, and the focus is in WebView2.
- The static SDL3 build fails with MSBuild FTK1011 (260-character path limit) when the build folder's path is long.
  The repo's own `target\` is fine: one more reason never to move `CARGO_TARGET_DIR`.
- Azahar 2126.2 creates its emulated NAND up to 93 characters under the game's folder in `retro_load_game`; past the
  path limit (Windows without long paths: 259 for a file) it aborts the whole process, no error (Trello #94). And when
  it cannot use its save directory at all (a folder it cannot reach, e.g. over 260 characters without long paths) it
  silently falls back to `%APPDATA%\Azahar`, shared by every game. Hence the app's `longPathAware` manifest
  (`app/src-tauri/windows-app-manifest.xml`, embedded by `build.rs`), the guard before the load
  (`CoreProfile::check_save_dir`, `savePathTooLong`), the refused start when the game's folder cannot be created
  (`saveFolderUnavailable`) and the watch on Azahar's own folder after the session (`coreSavedOutsideGame`, #97). Test executables carry no manifest: on Windows they keep the
  260 limit whatever the policy says (the headless example's `--max-path`).
- A Windows audio device can open with 8 channels: `audio.rs` writes left/right on the first two and zeroes the rest.
- Branches developed in parallel break each other without a textual conflict (#70 renamed
  `AppState::game_path` to `game` and changed `GameFiles::new` to take a `GameKey`; #86 still used both and its merge
  had no conflict there). After merging `develop` into a branch, build and test the touched crates before committing
  the merge.
- A cargo feature that is off by default needs clippy both ways, with and without it (`bench` off left 8
  items unused). Items only that feature reads take `#[cfg_attr(not(feature = "…"), expect(dead_code, reason = …))]`;
  put it on the method, not on the field the method reads, or the field's expectation is unfulfilled.
- Do not start a build in a worktree while a merge or checkout is writing its files: a build once read the
  old `Cargo.toml` with the new code (`unresolved import md5`).
- Unit tests of `app/src-tauri` must not reach Tauri's runtime (an `AppHandle` method called from tested code): the
  test exe then imports Windows entry points it cannot load and dies with `STATUS_ENTRYPOINT_NOT_FOUND`
  (`health.rs`). Keep the `AppHandle` behind a closure made where the app exists.
- A catalogue entry can be marked wired while nothing reads it (`video.filter`, `video.vsync`, `speed.spstart`,
  Trello #109 / #123, wired since). Before building on a
  setting, grep for its reader (`settings/keys.rs`, the interface), not only `wired`.
- Samsung's launcher (One UI) fills an adaptive icon's transparent background with black and crops it tighter than the
  72 dp preview: the Android icon has a solid background (amber) behind the mark, and is checked on a phone.
- The test phone (Galaxy S23 at a larger display size) is 360 × 780 CSS px, not 412 × 892: phone layouts and headless
  checks use 360 × 780 and 780 × 360 first. Debug builds go on with `adb install -r`, which keeps the app's data.
- A fix tried on a phone from a test worktree is not on `develop` until it is merged: check
  `git merge-base --is-ancestor <branch> develop` before calling it done.
- A debug build and the Play build are signed with different keys: Android refuses one over the other, and the
  uninstall in between deletes every save on the phone. Export the saves first; no `.debug` package.
  `hasFragileUserData` only keeps data for a build with the same signature.
- Android SDK packages carry a minor number since Android 16: `compileSdk = 37` is `platforms;android-37.0`
  (`platforms;android-37` does not exist and sdkmanager fails).
- A reusable workflow (`play-release.yml`) gets its environment's secrets only when the caller says
  `secrets: inherit`; without it they are empty strings, not an error. Its permissions cannot exceed the caller's.
- The Tauri CLI writes Android's versionName / versionCode only from its config's `version`; with it gone from
  `tauri.conf.json` (the version lives in Cargo.toml), the build passes it with `--config` (`versions.mjs
  tauri-config`). A bare `pnpm tauri android build` is versionCode 1: never upload it.
- Google Play's API refuses the first upload of a new app: the first AAB goes in by hand in Play Console.

## Project rules

- **No `#[cfg(target_os)]` outside `crates/emudome-platform`**, nor Tauri's `#[cfg(desktop)]` / `#[cfg(mobile)]`, nor a
  `[target.…]` table in a `Cargo.toml` (the OS gate in `scripts/check`, with its temporary exceptions). macOS exists as a stub but is **not** compiled
  (no Apple license). iOS is excluded. The code must stay ready to add macOS without rewrites.
- **Never include, download or point to Nintendo files** (games, BIOS, firmware, keys). The user adds the games only.
  The cores use their built-in open source replacements. 3DS games must be decrypted.
  Syncing the user's own games to the user's own Google Drive (planned, `docs/decisions.md`) is not EmuDome
  distributing them: it is allowed.
- License GPL-3.0-or-later; the cores are separate projects with their own licenses.
- Features live in the shell, not in the cores: same interface for GB, GBC, GBA, NDS and 3DS.
  Where a core cannot support a feature, the interface shows it disabled with the reason.
- **No `unwrap()` outside tests, no `_ =>` on an enum, no glob imports** (`use x::*`): declared in
  `[workspace.lints.clippy]` of the root `Cargo.toml`, every crate opts in with `[lints] workspace = true`.
  Where a fallback arm is unavoidable (a `#[non_exhaustive]` enum from another crate), an `#[expect]` with a `reason`.
- LF line endings everywhere (`.gitattributes`, `.editorconfig`).
- Formatting: Prettier for the frontend (`app/.prettierrc.json`), `cargo fmt` for Rust. Nobody formats by hand.
- pnpm only for the frontend (`packageManager` and `devEngines` in `app/package.json`).
- Settings will be the strong point (Phase 1): levels Default → Global → Console → Game → Session,
  plus a "per device" axis. UI generated from a single schema in Rust. Do not write scattered settings by hand.

## Engineering rules (from the audit)

The audit found the code tidy where it is easy to test and fragile at the edges: exit paths, identity, shipped
binaries, the Rust ↔ TypeScript bridge, platforms nobody compiles. Each rule below closes one of those root causes.
Apply them to every change, including small ones, and say in the card when a rule could not be met.

1. **User data is never lost.** Saves, states, settings and the library are written only through one atomic helper
   (temp file + fsync + rename). Every way a game or the app can end flushes them: closing the game, closing the
   window, quitting, Android going to the background, abandoning a hung game, the crash dialog. A file that could not
   be read is never treated as empty and never overwritten. A new persisted file or a new exit path comes with a test
   that the data survives it.
2. **One identity per game**: the library's content id (`<console>:<hex>`). Anything stored per game (saves, states,
   settings, covers, play time, sync) is keyed by it, never by a path or a file name.
3. **Shipped third-party binaries are pinned and verified**: a recorded version and checksum per core and platform,
   an explicit list of what goes in a package, its licence and source offer next to it. A change to `bundle` in
   `tauri.conf.json` or to the Gradle `jniLibs` updates `THIRD_PARTY.md` in the same commit.
4. **Design for the biggest console and the phone, not for GBA.** Before touching the core host, video, audio,
   input or save paths, check the change against 3DS (multi-GB ROMs passed by path, GPU frames, states of tens of MB,
   analog sticks, multi-threaded cores) and Android (background, process death, memory). Nothing heavy runs under a
   lock the audio callback or the renderer also takes; no disk I/O on the emulation thread or in the audio callback.
5. **One source of truth across the bridge.** What Rust knows (file extensions, setting keys and defaults, enums,
   DTOs, error codes) is never typed again in TypeScript or in another Rust file: it is generated or asked for. A
   setting the user can change is either read by the code or shown disabled with the reason.
6. **Errors never vanish.** Every `emu.*` call has an error path that reaches the user or a deliberate, commented
   ignore; no bare `void emu.x()`. A backend failure that changes what the user gets (video fallback, no audio
   device, controllers unavailable, a core refusing a game) reaches the interface as an `ErrorCode`, not only the log.
7. **Async results are applied only if they are still current**: a response to an older request (another scope,
   another game, a newer reload) is dropped.
8. **Green on Windows is not green.** A change to shared code is compiled for Android and Linux too; Tauri's
   `#[cfg(desktop)]` / `#[cfg(mobile)]` and target tables in `Cargo.toml` count as OS branching and belong to
   `crates/emudome-platform` like `#[cfg(target_os)]`.
9. **The docs say what the code does.** A commit that changes a fact written in this file, `docs/architecture.md`,
   `README.md` or `THIRD_PARTY.md` updates it in the same commit; «Current state» and `docs/known-gaps.md` are checked at every merge.

Which of these a script will check, and when: Trello #72 (phase 1 done: Android clippy, the cfg gate with
`desktop` / `mobile` and target tables, exact pins, the gate's exceptions down to `lib.rs`; still open: Linux, the merge rule).
Rule 5 is checked by #73 (the generated contract below; what is still typed by hand is listed there). Rule 6's `void emu.x()` / bare `emu.x()` is refused by ESLint
(#74, `app/eslint.config.js`, its fixture in `app/src/lib/lintRules.lint.test.ts`): a call hands its promise to
`report` / `ignore` / `settle` (`app/src/lib/errors.ts`) or awaits it, and `catchEverything` (main.ts) reports what
escapes. Until then the others hold by review (listed below).

## What is checked, and what holds only because it is read

`./scripts/check.ps1` (`scripts/check`) is **the** list: the README, the pre-commit hook and this file point to it
instead of repeating commands. No CI for the checks, by choice (GitHub Actions only builds and uploads the packages: the
Android one to Google Play and the Windows installer to GitHub Releases, `stage`'s test builds as pre-releases,
`main`'s releases with the updater's `latest.json`). It runs everything and summarizes what failed, and what was
skipped because this machine lacks a tool ("green, except the skipped steps above"). It first checks the Node
version (`scripts/node-version.mjs`, against `engines.node` in `app/package.json`) and stops there on a wrong one.

**Checked**: `cargo fmt`, clippy with the workspace lints (no `unwrap`, no `_ =>` on enums, no glob imports),
clippy for Android (`aarch64-linux-android`: the crates with no C code (libretro-sys, emudome-platform) always, the
whole workspace when an NDK is found, else skipped),
`cargo test`, the licence check (`cargo deny check licenses` with `deny.toml`, `scripts/npm-licenses.mjs`),
`THIRD_PARTY.md`'s generated tables equal to a fresh run of `scripts/third-party-tables.mjs --check` (blind spots: a
stale `app/node_modules`, the spike's workspace, the hand-written sections), one version (`scripts/versions.mjs`:
the workspace `Cargo.toml` version equal in `app/package.json` and `tauri.conf.json`, every member inheriting it),
`--fast`'s package map (`scripts/rust-packages.mjs --self-test`: every workspace member's folder, and each file a
member includes from outside it, maps to that member; `--fast` diffs the branch's commits and working tree against
where it left develop; blind spot: a file a test reads at run time from outside its package, listed by hand),
`vue-tsc`, ESLint (the import style, no dropped `emu.*` call, and no `watch` on a getter that returns an array
(#184: `watch(() => [a, b], cb)` runs its callback at every re-run, equal values included; an array of sources
`watch([() => a, () => b], cb)` or a primitive key instead; blind spots: `watch` under another name, an array built
elsewhere or returned from inside an `if`, an object literal; the rules' fixtures in `app/src/lib/lintRules.lint.test.ts`)
included), Prettier (`format:check`), Vitest (`pnpm test`), the design system conventions
(`scripts/scan-conventions.mjs`, blocking in every file: no literal colour, alpha modifier or `dark:` in classes, no
px / rem / em length or bracketed opacity, z-index, duration or curve in a class, no bare-number opacity / z-index /
duration / edge width / outline offset, no `!` override, no string variant, no raw `<button>` / `<input>` outside
`design-system/components`, no `<style>`, no `phone` / `touch` prop used only in `:class`, no hand-written widget role (`dialog`,
`radio`, `menu`…) outside `design-system/components`, no `<Button>` named with both
`aria-label` and `title` (an icon alone takes `label`, #104), no `<Button>` / `<Link>` / `<ListItem>` / `<MenuItem>` /
`<Card as="button">` with no action (a handler, `to`, submit, `as-child`, a static `disabled`, a wrapper that gives
it one, the component's root, or `<!-- no-action: why -->`, #112), and nothing of the old design system (its
`design-system-legacy` path or a `legacy-` name) anywhere in `app/src`, CSS files included; the rows and what each cannot see are in
`docs/frontend-conventions.md`), and the gates: no merge conflict marker,
no OS or form-factor code outside `crates/emudome-platform` (`cfg` naming `target_os` / `target_family` / `windows` /
`unix` anywhere; `desktop` / `mobile` and `[target.…]` tables in `Cargo.toml` too, except the temporary list in the gate:
`lib.rs` of `app/src-tauri`, whose `#[cfg_attr(mobile, tauri::mobile_entry_point)]` must sit on the app crate's own `run`; no target table left there), tauri / wgpu /
librashader pinned with `=`, `invoke` only in `app/src/emu.ts`, no emoji,
no Nintendo files by name, no signing keystore (`*.jks`, `*.keystore`, `*.p12`, `*.pfx`) in the repo, no hardcoded
visible text in `.vue` templates (`scripts/visible-text.mjs`), the Kotlin classes Rust loads by name kept from R8 by
`crates/emudome-platform/android/consumer-rules.pro` (`emudome-platform`'s `tests/proguard_keep.rs`; blind spot: a
name built at run time), and the cores (`scripts/cores.mjs check --self-test`:
`cores.lock`, the bundle lists, `cores/SOURCES.md`, the Gradle build and `THIRD_PARTY.md` agree, and the versioned
Android project `app/src-tauri/gen/android` is there and adds no jniLibs folder of its own, and a core built from
source names its source archive, CMake options and existing build scripts, its patches and the notices kept in
`patches/` match their sha256, and no library installed in `cores/` holds the bytes `scripts/core-forbidden.mjs`
lists; it cannot see whether a URL still serves the pinned bytes, or whether a source build still gives the pinned
sha256, only a fetch / build can, nor a library not fetched).
Each gate's comment says what it cannot see. The pre-commit hook runs the fast ones (`cargo fmt`, conflict markers,
Prettier on the staged frontend files).

**Checked by the Rust ↔ TypeScript contract** (Trello #73, in `cargo test` and Vitest; `docs/architecture.md` «How the parts work together»): the
bridge's types and the `SettingKey` union are generated and not stale; every `ErrorCode` has `errors.<code>` in both
message files; en.json and it.json have the same keys, placeholders and plural cases; every catalogue key, option,
page, section and group has its texts and no text is left for a key the catalogue lost; a setting's description
names a key (F9, L3 + X…) only in its `keys.keyboard` / `keys.controller` part, which the row shows only for an input
that is there (#148, `descWithKeys`; `speed.ffmode`, the Tab key's own setting, excepted); the keys the Rust code reads
exist with the kind it reads (at compile time, `settings/keys.rs`); the catalogue entries nothing reads are an exact
list in a test and shown disabled; every wired entry has a reader (`every_wired_setting_has_a_reader`: a typed key of
`settings/keys.rs`, a core option rule of `settings/core_values`, or the interface's list `app/src/lib/settingReaders.ts`,
whose Vitest checks each key is still named by an interface file outside the settings screens; the entries wired with
no reader yet are an exact list in that test; blind spots: a typed key nothing uses, a file that names a key without
reading it, whether the reader honours every level). Seen failing once on a new `ErrorCode` variant, a renamed key, a
missing key, a key of the wrong kind and a reader taken out of the interface's list.

**Checked by the typecheck** (`vue-tsc`, `app/src/i18n/typed.ts`): every `t()` key is a `MessageKey`, the paths of
en.json taken as a type (no generated file), so a typo or a text removed from en.json does not compile, in scripts and
in templates. vue-i18n's own `t` takes any string, so components import `useI18n` from `@/i18n/typed`, never from
`vue-i18n` (ESLint, `TYPED_I18N`, its fixture in `app/src/lib/lintRules.lint.test.ts`); the typed one has `te` open,
since it asks whether a key exists. A key built at run time is a template literal over a closed union
(`errors.${code}`, `console.${id}`: checked as a whole) or a `Record<…, MessageKey>` map, so a value Rust adds does
not compile until its text exists. `app/src/i18n/typed.test.ts` holds the refused lines as `@ts-expect-error`. Blind
spots: `backendKey(key)` trusts a key whose last part is backend data typed as `string` (an option, page, section or
group id, a core name): the parity test is what holds those texts, and it is the one place to grep for a key not
checked; `te()` and `<I18nT keypath>` take any string.

**Held only by review** (no script can see them):
- The Rust backend sends codes and values, never sentences (the contract checks that each code has its texts and
  parity that no message shows a `{detail}`, not what a string parameter holds: `effectNotLoaded`'s `detail`, the
  shader compiler's text, is the one left, and no message shows it).
- Text built in `<script>` or TypeScript (toasts, computed labels) goes through `t()`: the visible-text gate reads
  templates only.
- Features live in the shell, not in the cores; a feature a core cannot support is shown disabled with the reason.
- Settings come from the single schema in Rust, never written by hand (keys are typed; which ones a screen picks,
  e.g. the quick menu's rows, is still written in the interface).
- A setting's reader does what its row says, at every level the row offers, live or at the next start as the row
  tells: the reader check sees that something reads the key, not what it does with it.
- A control does what it says: the `dead-button` scanner rule sees that an action is bound, not that the handler
  does something or that a parent listens to the event it emits; a feature not ready is disabled with its reason.
- Every action the user starts says how it ended: done (a toast saying what happened), stopped by its X, or its
  failure; a screen that changes visibly at the end (a dialog closing, the signed-in view) says it by itself.
- A control whose action may be slow (a Drive call, a file read or write, a scan, a core loading, any awaited
  command) shows it is working on the press, before anything is awaited: Button's `loading`, the flow's scene or
  strip, a progress line. Never a wait with nothing on screen (#188, audit #194).
- Every menu is fully usable with the controller: a new screen registers `useNavScope` (`app/src/nav.ts`)
  and marks its first element; the routing itself is unit-tested (`hotkeys.rs`), the scope tree and the primitives'
  keys too (`nav.test.ts`, each component's test through `design-system/components/navHarness.ts`), the screens are not.
- Texts follow the Kit's writing rules (PATTERNS «Testi», summed up in «Interface and tone»).
- The design system's look as the Kit draws it (tonal levels, one Emphasis High per decision context, the four
  signals, glass only on the functional layer, Lucide icons), and the 1:1 port of its values (tokens.json is the source).
- Which form a button takes (#104, docs/frontend-conventions.md «Icons on buttons»): main actions and the actions of
  dialogs, cards, banners and step feet icon + words; repeated row / tile actions and toolbars the icon alone with
  `label`, except an icon that could be misread (refresh, sync, remove): icon + words, a phone shows no tooltip; links, option pickers, tabs' words, page lists, click areas and pad keys words; a dialog's quiet way out
  words. Its icon goes through Button's `icon`, not the slot.
- What the conventions scanner cannot see: a length in % / vh / vw, an icon size passed as a prop (`:size="14"`), a
  `style` binding, a look-only `phone` / `touch` prop read in `<script>` or passed down to a child.
- Clean code in the interface (see «Interface structure»): small components with one job, logic in composables and
  tested pure functions, nothing duplicated across screens, names that say what a thing is for.
- The nine «Engineering rules (from the audit)»; the OS gate cannot see a `cfg` split across lines, code
  chosen at runtime, or a target table written as dotted keys. Linux is compiled only by running the check on Linux,
  the whole workspace for Android only where an NDK is installed, and nothing links or runs on a device.

**A rule arrives with its check, in the same commit**: a rule added here either comes with its lint / test / gate
(seen failing once on a real violation or a fixture, its blind spots written next to it), or is added to the
review-only list above. A rule in neither place is the thing this section exists to stop.

## Interface and tone

- Design system: **EmuDome Design System v2.1, the Kit**, https://claude.ai/artifact/X8dmuhRq3kQuCNE4wuafck (its
  `tokens.json`, `docs/FOUNDATIONS.md`, `docs/PATTERNS.md`, one card per component), and the screens drawn on it,
  https://claude.ai/artifact/RcgACyy6UrZdebdp3gdS1v. They are the source: the code follows them 1:1 and never
  «corrects» them; a doubt about the design goes on the Trello card «Dubbi UX sul nuovo design», and the port goes on
  as drawn. Never modify or regenerate the artifacts from the code.
- The look (Kit README and FOUNDATIONS): a handheld console's **shell** holding a **screen**.
  - The shell is warm graphite; its levels are told apart by tone (`surface-lowest` … `surface-bright`, the `tonal`
    veil under every control), not by lines; lines only as an accessible edge (`outline`), shadows only on what floats.
  - The colour comes from the games: the haze of the cover in front, cards tinted with the game's colour brought to
    a fixed lightness, generated covers.
  - The accent (amber, the app icon's #faa40f, or one of four others the user picks: `data-accent`) fills only the
    **Emphasis High, one per decision context**. Action, chosen / «where you are» (`selected` with its mark, never
    colour alone), focus (a light ring set apart, never the accent) and the small mark (`accent-text`) never look
    alike.
  - Glass only on the functional layer (bars over the content and over the game), never on content cards; the quick
    menu is opaque (`surface-high`).
  - Three densities from the container, never from a prop: desktop, phone (`touch:`), TV (`tv:`); the phone of
    reference is 360 × 780 (780 × 360 on its side).
  - Lucide icons at 1.75 stroke, no emoji; Geist for everything, Geist Pixel only as a signature.
- In game **no interface**: everything goes through the quick menu (Esc / Home button).
- **Every menu is fully usable with the controller** (d-pad/stick to move, A confirms, B goes back), as well as with mouse and keyboard.
  No screen may require mouse or keyboard.
- Texts (the Kit's PATTERNS «Testi», in every language): short and direct, for the casual player and the expert
  alike. The app never says «I» or «we»: the subject is the thing («Il file del gioco non si legge») or EmuDome in
  the third person when it acts; «tu» only in the imperative, when an action is needed («Scegli una cartella»). A
  button is a verb that says the result; a confirmation repeats the title's verb, never «OK» / «Sì». Errors say what
  is wrong and, when known, what to do. No exclamation marks, emoji, slogans or service enthusiasm; the design's
  words («Normale · Veloce · Lento», «Effetto schermo», «Spazio»); less text: a line nobody misses goes.

## Interface structure (design system)

Cleanliness, components and tokens, so that changing anything later happens **in one place**,
written as clean code. `docs/frontend-conventions.md` is the full reference.

- **One design system**, `app/src/design-system/`: the Kit's (DS v2.1), under the Kit's names (tokens, named looks,
  components, the Kit page). Every screen is written on it; the design system the screens used before it is gone,
  and `scripts/scan-conventions.mjs` (`legacy-free`) refuses its import path and any `legacy-` name anywhere in
  `app/src`.
- **Tokens** in `app/src/design-system/tokens/`, one file per family: `colors.css`, `typography.css`, `spacing.css`,
  `radius.css`, `border.css`, `shadow.css`, `opacity.css`, `motion.css`, `layers.css`, and the Kit's density variables
  (`--d-*`) in `density.css`; imported by `design-system/index.css`, the interface's one Tailwind entry.
  - Every value is the Kit's `tokens.json`'s, under the Kit's name (`--surface`, `--size-control`, `--radius-lg`), never
    invented and never synced back from the repository. Tailwind v4 reads them with its default scales **reset**: a
    colour, size, radius, shadow or duration that is not a token generates no class at all (`p-13`, `rounded-[5px]`).
    Preflight is off.
  - The class names (design-system/README.md «Kit names and Tailwind classes»): colours `bg-surface`, `text-ink-muted`;
    spacing on the Kit's 4 px scale (`p-4` = 16 px, `gap-0.5`); sizes and layout (`h-control`, `size-icon`,
    `px-layout-margin`); type roles as whole styles (`text-body`); radii `rounded-xs` … `rounded-2xl`, `rounded-full`;
    `shadow-md`, `duration-fast`, `ease-out`, `z-menu`, `outline-ring`.
  - Themes (Scuro / Nero / Chiaro) on `[data-theme]`, the five accents on `[data-accent]` (`dome`, `iris`, `cobalt`,
    `lagoon`, `berry`: `general.accent`'s swatches, `design-system/lib/accent.ts`; set on `<html>` by
    `lib/appearance.ts`), the accent's roles worked out with `light-dark()` as in the Kit; the nearest ancestor wins,
    so the Kit page nests them. A theme or accent change needs no class.
  - The game's colour (`--game`, a generated cover's `--cover-bg`) is never used raw: named utilities bring it to a
    fixed lightness with `oklch(from …)` (`bg-game-card`, `bg-game-well`, `bg-cover-generated`, `text-cover-mark`);
    glass (`glass`, `glass-thin`, `glass-bar`) and the haze (`haze`, `cover-1/2/3` at `haze-opacity`) are named
    utilities too (`design-system/styles/utilities.css`). Each `oklch(from …)` has a plain fallback before it, and
    `light-dark()` a per-theme fallback under `@supports not`, for a WebView that lacks them.
- **Primitives** in `app/src/design-system/components/<name>/` (the redesign's cards 02–06), all on **Reka UI** (one
  standard, no hand-made ones): `index.ts` re-exports, `variants.ts` holds the variants as `as const` constants
  (a constant such as `<Name>Variant.<Look>`, never a string), the parts are `.vue` files. A screen never restyles a primitive;
  a missing look is a new variant, in the Kit first. Buttons follow the Kit's model (Emphasis High / Medium / Low ×
  Tone); an action inside a field is an InputAction, not a Button; icon + words for a view's main action and for
  dialogs, cards and banners, the icon alone (its name in the tooltip) for actions repeated on rows and covers.
- **Every visual value is a token**: colours, edges, margins, paddings, gaps, radii, shadows, opacity, type,
  durations, stacking. A value the Kit does not have is a question for the design (the «Dubbi UX» card), never a
  literal in a screen. Internal design variables only, not user settings.
- **The look, in numbers** (FOUNDATIONS «Densità», «Raggi»): controls 28 · 32 · 40 on the desktop, 40 · 48 · 56 on the
  phone (a touch area of at least 48 whatever the control measures), 56 · 72 · 80 in TV; page margin 32 · 16 · 96
  (TV: 60 above and below); radii 4 · 8 · 12 · 16 · 20 · 28 · pill in three families (actions are pills, values and
  filters rounded rectangles, containers grow with their size: a card 16 · 20 · 28), nested radius = inner + padding
  for the element in the container's corner; type roles per density, no uppercase, weights 400 / 500 / 600, nothing
  under 12 px; appearing things rise 4 px while fading or start from 97 %, a pressed button goes to 97 %, the TV focus
  grows to 105 %; `ease-out` for everything that moves.
- **Densities**: one `data-density="touch"` on `<html>` for the phone, upright and on its side (#29;
  `composables/useDensity.ts`, called by `App.vue`), and the `touch:` variant; components never take a
  `phone` / `touch` / `tv` prop just to change their look. The phone's shell keeps clear of the system's bars and the
  notch with `env(safe-area-inset-*)` (`viewport-fit=cover` in `index.html`; the Kit's `--safe-t` / `--safe-r` /
  `--safe-b` / `--safe-l` and the `safe-*-touch` spacing tokens).
- **Interface size on a computer** (Trello #240): the interface is drawn at the page's CSS `zoom` on `<html>`
  (`lib/appearance.ts`: `a11y.textsize` times `layoutScale`, the product kept in `uiZoom`, which the game's layers and the
  popovers divide by). `layoutScale` is `lib/interfaceScale.ts`'s (pure, tested), set by `useUiMode`: `general.uiscale`
  Automatica grows with the window, 100% at 1280 CSS px wide, +25% per 640 px (125% at 1920, 150% at 2560) up to 200%, in
  steps of 5%, held back so a short window keeps 640 px of height; 100% / 125% / 150% fix it; TV mode (its own
  `--tv-scale`) and the phone are always 1. Anything positioned in CSS px from the window's size (the key table's box)
  divides by `uiZoom`.
- **TV mode** (Trello #30): one `data-layout="tv"` on `<html>` (`composables/useUiMode.ts`, the decision pure in
  `lib/uiMode.ts`: `general.ui`, or at Automatica the answer to the TV question, `components/tv-mode/TvModeDialog.vue`:
  a controller connecting, or connected at startup, outside TV asks «Passare alla modalità TV?», the last one leaving
  TV asks to go back (in place of the «controller disconnected» Snackbar, closed by a reconnection); the answer holds for
  the run, «Non chiederlo più» saves it as `general.ui`; in game the game pauses meanwhile and Esc does not answer it;
  full screen no longer decides; never on a phone) and the
  `tv:` variant. TV sizes are the «TV» tokens (`typography.css`, `spacing.css`, `border.css`), drawn for 1920 × 1080
  and scaled by `--tv-scale`, the window's ratio to it on the tighter side (smaller on a small monitor, larger on a
  4K TV, never under half: `tvScale`, `lib/uiMode.ts`). Its own parts: the shell's Navigation in the head (the
  design system's, sections stepped by L1 / R1 from anywhere, no wrap at the ends), `TvButtonBar` and `TvGlyph`
  (the connected controller's glyphs by position and `pad.confirm`,
  `lib/padGlyphs.ts`), the library's shelves (`components/library/tv/`), Settings (the desk's `SettingsView` on
  the Kit's rows, drawn with the TV sizes: the pages on the left, the rows on the right; ◀ ▶ change a short
  choice / switch / slider / colour in place (`components/settings/tvStep.ts`, pure), A opens the others, X resets,
  L2 / R2 change the level); the pages of Salvataggi and Cloud, «Controller e tastiera» and a game's details at the
  TV sizes too.
- **`cn()`** (`app/src/design-system/lib/cn.ts`) merges classes and learns the token names from the token CSS
  (`design-system/lib/themeKeys.ts`).
- **Controller**: one generic rule in `nav.ts`. An element that owns its keys (by the attributes Reka renders, never
  by component name) takes the arrows along its axis and Enter; a controller step is sent to it as that key; at its
  ends nav.ts moves spatially. The keyboard's up / down on a horizontal slider and on a closed Select are steps as
  the d-pad's (the components take them from Reka in a capture handler: no value change, no list opening); any
  other keyboard arrow a control already handled (`defaultPrevented`) is not a step too, except on a roving group's
  item and in an open menu (Reka stops arrows there that move nothing); the controller's steps are untouched. Select, Dialog, Popover and DropdownMenu take B while open; a menu item owns Enter
  (its arrows stay nav.ts's, inside the menu's scope); entering a radio group lands on its chosen radio, a row of tabs on its selected tab.
  Tested in Vitest (`nav.test.ts`, and each component's test through `design-system/components/navHarness.ts`: the
  tab rule in `tabs/tabs.test.ts`) and in a real browser (`scripts/headless/kit-nav.mjs`). A slider owns its arrows
  except the one past its end, which moves spatially (a held ◀ ▶ stops at the end: only a new press leaves it), and
  an element with a child marked `data-nav-box` is measured there (a setting row's link, so ◀ ▶ reach the row's
  control).
- **Kit page** (`app/src/design-system/kit/`, `#kit`, development only, not in the build): the foundations and every
  component of the design system in the theme, accent and density chosen at its top, to compare with the Kit's
  cards (`scripts/headless/compare-design.mjs` puts a card or a Screens frame beside it at one size). Each section is
  `kit/sections/<Name>Section.vue`, found by its file name (`import.meta.glob`): a card adds its file and touches no
  list. It opens in a plain browser (`pnpm dev`, then `#kit`): `emu.ts` stands in for Tauri there (development and the
  Kit page only). It is also the review board: `KitIssue`s under a section, counted by `KitIndex`.
- Tailwind reads classes from the whole of `app/src` (`@source '..'` in `design-system/index.css`, the message files and
  `generated/` left out), so a new folder needs no line there.
- **Where a file goes** (`app/src/`), by what owns it:
  - `design-system/`: the design system, all of it (tokens, named looks, primitives in `components/<name>/`, their
    helpers, the app's mark in `brand/`, the Kit); `design-system/README.md` is its map. It imports nothing of the app
    but `nav.ts` and `generated/` (ESLint, `app/eslint.config.js`; `kit/` may import the feature components).
  - `components/<feature>/`: everything one feature is: its screen root (`LibraryView.vue`, `QuickMenu.vue`…), its
    parts, its composables (`useX.ts`), its pure modules (`x.ts`) and their tests. A component another feature reuses
    stays with the feature it belongs to and is imported from there (`settings/SettingRow.vue`, `saves/SettingsSubpage.vue`).
  - `composables/` (`useX`) and `lib/` (plain modules and helpers) only for what 2+ features, or the root for the
    whole app, use. A module only one feature uses moves into that feature's folder.
  - The root holds the app's wiring only: `main.ts`, `App.vue`, `emu.ts`, `nav.ts`, `styles.css`, `i18n/`,
    `design-system/`.
- **Imports**: `./name` for a file in the same folder, `@/path` for anything else (never `../`, never `./sub/x`),
  so a path reads the same in every file and a move changes only the moved file's importers. `vi.mock` names the
  module as it is imported. Checked by ESLint (`no-restricted-imports` and `no-restricted-syntax`,
  `app/eslint.config.js`); blind spot: a path that is not a plain string literal.
- **Clean code**: small components with one job (a screen composes panels, a panel composes primitives); logic in
  composables (`useX`) and pure functions with tests, the template only composes; nothing duplicated across screens
  (one slot tile, one button tester, one combo table, one confirm dialog); names that say what a thing is for.
- **Checked** by `scripts/scan-conventions.mjs` (in `scripts/check`, each rule self-tested on its fixture, blocking in
  every file): the rules listed in «What is checked». The conventions as a whole, and what each scanner rule cannot
  see: `docs/frontend-conventions.md`.

## References

- Analysis and integrations (cores, platforms, settings catalogue, risks, roadmap):
  https://claude.ai/artifact/A8hWdUgrW6qieC7XxQm6ou
- Interface prototype (draft, paused): https://claude.ai/artifact/HeL9MWZ9Pd41dGLGCZWzaj
- `docs/decisions.md`: the project's tooling and product decisions with their reasons (GB/GBC support, Google Drive
  sync, game identity from the content, no cover scraping, positional face layout, NDS/3DS screens composed by
  EmuDome, no core of our own). Read it before designing anything they touch.
- `docs/customization.md` (what can be customized, how, at what cost), `docs/feasibility.md` (desk checks of
  those decisions), `docs/combo-tasti.md` (controller combos), `docs/fase0-esito.md` (Phase 0 test log),
  `docs/release.md` (the version, the packages as they are, the release flow: tag on `main`, built from a clean clone).
- Roadmap:
  - Phase 0: video, GBA, Windows and Android
  - Phase 1: desktop shell (library, settings engine, complete saves, shaders with librashader)
  - Phase 2: NDS
  - Phase 3: 3DS
  - Phase 4: full Android
  - Phase 5: extras

## Known gaps of the prototype (intentional, for later)

The list lives in `docs/known-gaps.md` (core options, touch controls, Android controllers and folders, regional
versions, window / video / audio settings, DS / 3DS screens, TV mode, the phone, «Gestisci lo spazio», search and
notifications, cores and releases, the game key migration, rewind and covers, the core host, Google Drive sync and
the Cloud interface). Read it before working on one of those areas; a change that closes or opens a gap updates it.

## Design and interface work

There is no separate Cowork session any more. The Kit (DS v2.1) and the Screens artifact (both linked in «Interface
and tone») are the reference: the code ports them 1:1.

**Who does what:**
- **Interface and design: with the owner, in dedicated sessions.** The UI step cards (screens, layouts, flows) are not
  started autonomously. Claude Code does not invent or restyle UI on its own: a visual problem it notices goes on Trello
  for the owner, not into the code. New user-visible texts follow the existing tone and are listed on the card for the
  owner to review; they follow the Kit's writing rules.
- **Claude Code: backend structure and feasibility.** Rust crates, cores, platforms, video/audio/input, IPC, settings
  engine, build and checks, prototypes that answer "can it be done", and the interface wiring of what is already
  designed; until a design exists, the UI stays a functional placeholder (correct, i18n, controller-usable,
  design-system tokens), not a design proposal.

**The design is ported, not interpreted**: looks, layout, order and words come from the Kit and the Screens artifact,
never from taste or from what a screen looked like before. A visual question the design leaves open is asked with a picture
(an artifact page with phone frames at the real size and the app's tokens), numbered options and one recommendation.

After every Phase 0 test, update **`docs/fase0-esito.md`** (create it if missing) in this format, without deleting the earlier entries:

```
## <date and time> · <what was tested>
| Item | Result | Notes |
| --- | --- | --- |
| 1. Native video under the menu | ok / ko / not tested | what is visible, screenshots if any |
| 2. FPS at 1× | measured value | headless or in app |
| 3. Audio | ok / ko / not tested | crackles, delay |
| 4. Controller | ok / ko / not tested | model |
| 5. Native vs webview | differences noticed | smoothness, latency |

Errors and fixes: files touched, error, cause, how it was solved.
Proposed next step: one line.
```

Rules: write only verified facts, mark "not tested" where the test is missing, do not change the sections of this file without telling the user.
