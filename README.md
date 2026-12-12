# EmuDome

One emulator for **Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS and Nintendo 3DS** (3DS in progress),
on Windows, Linux and Android. Rust shell with Tauri 2 and a Vite + Vue interface; the emulation cores are
interchangeable libretro libraries: mGBA (GB, GBC, GBA), melonDS DS (NDS), Azahar (3DS). EmuDome is free software
(GPL-3.0-or-later) and free of charge.

**No games, BIOS, firmware or keys.** EmuDome ships none and downloads none. You add your own games, dumped
from cartridges you own; 3DS games must already be decrypted by you. The cores run on their built-in open source
BIOS and firmware replacements; you can point EmuDome at your own dumps if you have them.

> State: **Phase 1, desktop shell; Phase 2 (NDS) started.** Phase 0, the feasibility prototype, is done: a game
> drawn natively under a transparent web interface holds up (`docs/fase0-esito.md`). 3DS is Phase 3, first milestone
> done: 3DS games open in the app on the Azahar core, rendered with Vulkan on the app's own GPU device (software
> rendering where Vulkan is not available); encrypted games are refused. Azahar is built by EmuDome from source for
> Android with its patches (`THIRD_PARTY.md`) and packaged in debug APKs only; Windows and Linux have no 3DS core yet. No
> release has been built yet (`docs/release.md`).

## What it has

- A library of your games, identified by their content (not the file name), with covers and play time; the cover
  grid draws only the rows near the screen, so it stays quick with thousands of games. A cover can be generated,
  the ROM's icon, or made from one of your screenshots or your own image, framed in the 2:3 cover (never
  downloaded). Regional versions of one game are grouped on one tile. On Android, game folders and files are
  picked through the system's document picker.
- Two video paths: **native** (wgpu draws on the window, the transparent webview sits on top; the default on
  Windows and Android) and **in the webview** (frames reach a canvas through the `emu://` protocol; the default on
  Linux). Screen effects (librashader presets) on the native path.
- The two DS and 3DS screens composed by EmuDome: layouts, swap, rotation, a custom layout editor, the DS lid; the
  touch screen driven by the mouse or by touch.
- Audio with resampling and latency control; fast forward, slow motion, rewind (off by default on phones and for
  3DS), pause, screenshots.
- Keyboard and controllers (SDL3 on desktop, the system's input events on Android), remappable, with L3
  shortcuts; every menu works with the controller.
- Touch controls on phones, per console and orientation, with an editor for their layout and two styles.
- Save states in slots, automatic saves kept in turn as a backup, the game's own saves; a game resumes from its
  newest save. A quick menu (Esc or the controller's Home button).
- Settings at several levels (global, console, game, and changes tried in the quick menu) generated from one
  schema; three themes and five accent colours (amber by default).
- Layouts for the desktop, the phone (upright and on its side) and a TV mode for controllers.
- Search everywhere (Ctrl + K or the controller's Y) and a notification centre: what to do first, then by day,
  each notice with its action; arriving ones as banners, and on Windows as system notifications.
- Optional Google Drive sync of saves, settings and your own game files (desktop; sign-in is not available on
  Android yet).
- The desktop app updates itself from signed GitHub releases (`docs/release.md`).
- Interface in English and Italian (vue-i18n), chosen from the system language.

## Running on Windows

Requirements: stable Rust; Node in the range of `engines.node` in `app/package.json` (`.nvmrc` names one, the
check stops on another); pnpm as pinned by `packageManager` in `app/package.json` (the frontend refuses npm); the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (WebView2 is already on Windows 10/11); and CMake
for the SDL3 build (on PATH, or in the `CMAKE` variable; VS Build Tools 2022 ships one). The mGBA core is built
by EmuDome from source (`cores.lock`) and published in this repository's release `cores-mgba-<commit>`, which the
fetch script downloads; melonDS DS for Windows and Linux is upstream's release, pinned by sha256. Building it yourself (`-Build`, or when that download fails) also needs
git, VS Build Tools 2022 with the C++ tools and the Android NDK that `cores.lock` names (its clang-cl compiles mGBA).

```powershell
./scripts/fetch-cores.ps1                     # the cores pinned in cores.lock into cores/ (mGBA from our release)
git config core.hooksPath scripts/git-hooks   # once per clone: the pre-commit hook
cd app
pnpm install
pnpm tauri dev
```

On Linux the same steps work with `sh scripts/fetch-cores.sh` and Tauri's Linux prerequisites (WebKitGTK).

3DS games need the Azahar core, which EmuDome builds for Android only and packages in its Android APKs
(`./scripts/build-azahar.ps1`, or `./scripts/fetch-cores-android.ps1`, which downloads it from EmuDome's release
`cores-azahar-219d743` and builds it from source when that fails). Its source is EmuDome's cleaned copy of Azahar's
official tarball, which the same release holds and `node scripts/azahar-source.mjs make` makes again. Upstream's libretro builds
carry the 3DS keys and Nintendo's ClCertA, so EmuDome does not use them; a desktop build of Azahar is still to
come. Azahar creates files up to 93 characters below each game's save folder, and EmuDome refuses to start a
game whose folder would push them past the path limit (on Windows, turn on long paths, `LongPathsEnabled`, if
your data folder is deep).

Every check (format, lint, types, clippy, tests, licences, the project's gates) is one command:
`./scripts/check.ps1` (`sh scripts/check` on Linux or Git Bash). The list lives in `scripts/check`. While working
on a branch, `./scripts/check.ps1 --fast` skips the Android clippy steps and tests only the Rust packages changed
since `develop`.

Then "Open a game". The executable also accepts a game path as an argument and opens it right away. To try it
without games there is `tools/test-rom/emudome-test.gba`: a box per key that lights while the key is held, a bar that grows one column per frame, and a tone with a click at every key change.

Your data (saves, settings, library, covers, system files) lives in the folders named after the app identifier,
`it.domehub.emudome`: `%APPDATA%` and `%LOCALAPPDATA%` on Windows, `~/.local/share` on Linux.
`EMUDOME_DATA_DIR=<folder>` puts all of it in another folder instead (test runs). Older builds used
`com.domenghini.emudome`: the first start of a newer build copies those folders to the new ones once, verifies the
copy, and leaves the old folders as they were (remove them by hand when you are sure). Android does not carry
over: the new identifier is a different app there, so install it fresh.

## Building for Android

Requirements, on top of the above: a JDK 17, the Android SDK (platform 37, build-tools, an NDK; Android Studio
installs them), `rustup target add aarch64-linux-android`, and on Windows developer mode on (Settings > System >
For developers). Then, with the phone connected over USB and USB debugging on:

```powershell
./scripts/android-build.ps1 -Install           # debug APK (arm64-v8a), installed with adb; without -Install it only builds
```

`sh scripts/android-build.sh --install` does the same on Linux. The script's header lists every step; a release
APK (`-Release`) or the App Bundle for Google Play (`-Bundle`) is signed with a keystore kept outside the
repository, named by `EMUDOME_KEYSTORE`, `EMUDOME_KEYSTORE_PASSWORD`, `EMUDOME_KEY_ALIAS` and
`EMUDOME_KEY_PASSWORD`; without them the release build stops. The Android cores are pinned in `cores.lock` like
the desktop ones (mGBA and melonDS DS built by EmuDome, 16 KB-aligned).

How a release is made: `docs/release.md`.

### Controls

Default keyboard keys (remappable in Controls):

| Key | Function |
| --- | --- |
| Arrows | D-pad |
| X / Z | A / B |
| S / A | X / Y |
| Q / W | L / R |
| 1 / 2 | L2 / R2 |
| Enter / Right Shift | Start / Select |
| Tab (held) | Fast forward (on / off at each press with Settings › Game speed › Fast forward on the keyboard: Toggle) |
| Backspace (held) | Rewind |
| F1 / F4 | Quick save / load in the current slot |
| F2 / F3 | Previous / next slot |
| F9 | Show FPS |
| F10 | Show or hide the key table |
| F11 | Full screen |
| F12 | Screenshot |
| Esc | Quick menu |

The full list of keys and controller shortcuts: `docs/combo-tasti.md`, section 5.

Controllers: positional mapping (right button = A, bottom = B), Home button = menu.

## What has been verified

The full log, entry by entry, is `docs/fase0-esito.md`. In short:

- **Windows**: native video under the quick menu (wgpu on Vulkan), 59.7 FPS at 1×, audio heard,
  controllers through SDL3 (Steam Controller, 8BitDo). Last reported open: the window turns transparent in
  webview mode.
- **Linux** (virtual X11, mGBA 0.10.2): windowless host 1× ≈ 59.7 FPS, 2× ≈ 120, Max ≈ 900; the app in webview
  mode works. Native mode does not (the GTK surface covers the webview): that is why the webview is the Linux
  default.
- **Android** (Galaxy A71): native video under the WebView, ≈ 59.8 FPS (Vulkan), touch controls, the
  surface survives background and resume. Not tested yet: audio quality and delay (the test ROM has a tone and a click for it),
  controllers (read through Android's input events, not run on a device yet).
- **NDS** (melonDS DS, windowless, Windows): two screens, touch, 60 FPS at 1× on the test ROM, states.
- **3DS** (Azahar, windowless, Windows, homebrew, upstream's libretro build, no longer used): through the
  shell's host on the app's Vulkan device, 58.7-60.3 FPS at 1× (debug build), Max 685-802, two screens and touch; software renderer 43 FPS.
  Not tested yet in the app window, nor audio and controllers. Known Azahar crash: loading a
  state of content without a title ID (all `.3dsx` homebrew).

## Layout

```
crates/
  libretro-sys/      libretro API types
  emudome-core/      libretro host and the shell's pure logic: core loading, emulation thread, states, speed,
                     input routing, settings engine, library, saves, error codes
  emudome-platform/  everything that depends on the operating system or the form factor (one module per OS,
                     macOS stub; the Android Gradle library), controllers (SDL3 / Android input)
  emudome-sync/      Google Drive sync: sign-in, Drive calls, the sync rules (no OS code)
  hw-render-spike/   hardware-rendering spike, its own workspace, never built by the checks
app/
  src/               Vue interface (Vite); i18n/ holds the message files (en.json, it.json)
  src-tauri/         Tauri shell: window, wgpu video, cpal audio, the controller thread, commands, packaging
scripts/             core downloads, Android build, scripts/check (every check), git hooks
tools/test-rom/      GBA test ROM (homebrew, made here)
tools/test-rom-nds/  NDS test ROM (homebrew, made here: every key, the lid, the stylus trail)
docs/                decisions, specs, test logs, the release flow
```

Windowless test of the core host alone (handy on Linux/CI):

```bash
cargo run -p emudome-core --example headless -- <core path> tools/test-rom/emudome-test.gba
```

## Platforms

Windows, Linux and Android. macOS and iOS are not compiled (they need the Apple developer license), but the
system-dependent code is isolated in `emudome-platform` so macOS can be added without rewrites.

## Contributing and security

See `CONTRIBUTING.md` (contributions are under GPL-3.0-or-later, `./scripts/check.ps1` before a pull request)
and `SECURITY.md` (how to report a security problem privately).

## License

EmuDome is licensed under the GNU General Public License, version 3 **or (at your option) any later version**
(GPL-3.0-or-later): see `LICENSE`. The libretro cores are separate projects with their own licenses; every
third-party component and its license is listed in `THIRD_PARTY.md`.

**Additional permission (GPL-3.0 section 7).** As an additional permission, the copyright holders of
EmuDome give you permission to combine EmuDome's own code with the Google Play Services libraries
(`com.google.android.gms`, used by the Android build to sign in to Google Drive) and the Google Play Core
libraries (`com.google.android.play`: `app-update` and the `core-common` it brings, used by the Android build to
update itself through Google Play), and to convey the combination, without the GPL's terms applying to those
libraries. Their own licences (the Android Software Development Kit License, the Play Core Software Development
Kit Terms of Service) still apply to them, the GPL to all of EmuDome's code; this permission does not
extend to any third-party code, the libretro cores included, which keep their own licences. If you modify
EmuDome, you may extend this permission to your version, but you are not required to.

EmuDome does not include or download Nintendo games, BIOS, firmware or keys. The games you play are your
responsibility: use only copies you have the right to use, such as dumps of cartridges you own. EmuDome does not
condone piracy. The same notice is shown in the app, on the «Licenze open source» page.

Nintendo, Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS and Nintendo 3DS are trademarks of Nintendo.
EmuDome is not affiliated with or endorsed by Nintendo.
