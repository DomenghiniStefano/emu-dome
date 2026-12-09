# Architecture: the module map

Every crate and folder, module by module. Moved out of `CLAUDE.md` to keep the instruction files under their size
limit; `CLAUDE.md` «Architecture» keeps the overview and the cross-cutting rules. Read the part you touch before
changing a module, and update it in the same commit as a change that makes it wrong (engineering rule 9).

```
crates/libretro-sys      libretro API types and constants (added as they are needed)
crates/emudome-core      libretro host: LoadedCore (libloading), Session (emulation thread),
                         Command/Event, Shared (RGBA frame, audio ring, input, stats), speed, states, .sav,
                         ErrorCode (errors for the UI as code + params),
                         session/ (emu_loop.rs: the `Core` trait and `EmuLoop`, one method per `Command`, one
                         `step` per frame, every time passed in, tested on a fake core; libretro.rs: `LoadedCore`
                         + its callback slot as the `Core`; io.rs: the I/O worker),
                         testing.rs (`FakeCore`, `Gate`: a core without an emulator for the session's and the
                         shell's tests, `Session::start_with`),
                         console.rs (`ConsoleId`, `ConsoleId::ALL`; re-exported as `settings::ConsoleId`),
                         atomic.rs (`write_atomic`: the one way user data is written: temp file
                         `.<name>.<pid>-<n>.emudome-tmp`, fsync, rename, folder fsync where allowed;
                         `check_readable`: a store writing its copy in memory over a file first checks
                         that the file can still be read),
                         hotkeys.rs (controller routing: game / combos / menu navigation, the combo table),
                         lid.rs (#166: a core's lid chord pressed for `LID_FRAMES` frames the core runs,
                         then let go as long, so a press asked while paused reaches it; tested),
                         keyboard.rs (the keyboard's fixed keys `KEYBOARD_SHORTCUTS` and `KeyRouter`: keys in
                         game → game buttons and the same hotkey actions as the controllers; Esc, F8 (the input
                         display, `KeyAction::InputDisplay`), F10 (the key
                         table, `KeyAction::KeyTable`) and F11 are the page's, the router returns nothing for
                         them; pure, unit-tested),
                         key_table.rs (G12, #218: `Placement`, where the key table sits over the game: x, y, w, h as
                         fractions of the window and collapsed, the text of `pad.ktplace`; `valid_text`
                         is what the settings schema accepts for it; pure, unit-tested),
                         input_display.rs (#242: `InputDisplayState`, the buttons (`Button` order) and the two sticks
                         (`StickPosition`, percent) of a merged input `Snapshot`; `Gate`: the first offer and then only a
                         change, at least `MIN_INTERVAL` (33 ms) apart, a held-back change never lost; pure, unit-tested),
                         rumble.rs (vibration, `pad.rumble`: `Rumble` in `Shared`, the strength of the strong and weak
                         motor per port the core asked for through `GET_RUMBLE_INTERFACE` (the callback only stores
                         atomics, from any core thread), held off by the session while paused or rewinding and at its
                         end, forgotten at a reset or a load; `wanted` scales it by the row and gates it (a game open,
                         the quick menu closed, no capture, the game holding the controller), `pick_pad` the pad
                         being played among those with a motor, `Driver` what the device is told: only a change, and
                         again every 500 ms while it lasts (the device's duration is 1 s), a stop at once; pure,
                         unit-tested),
                         settings/ (settings engine: schema.rs types, catalog.rs the 188 entries,
                         mod.rs levels / resolve / session, store.rs files,
                         keys.rs the keys the Rust code reads, typed and checked against the catalogue when
                         compiled, and `Reader` (a value or the catalogue's default),
                         core_values.rs settings → core options, one table per core in core_values/<core>.rs;
                         presets.rs (`presets.preset`: the four presets as typed bundles written at the Global
                         level in one `set_many`, only keys the Global level accepts and something reads (the
                         3DS' `video.res3d` / `video.texf` / `perf.jit` are in the bundles, `perf.shcache`, Console
                         only, is not); `plan` lists the values that really change,
                         `Settings::preset_plan` / `preset_apply`);
                         pure, unit-tested)
                         video_sink.rs (`VideoSink`: where frames go, `VideoFrame::{Cpu, Gpu}`; the default
                         sink puts RGBA8 into `Shared::frame`), hw_render/ (`HwRenderHandler`: SET_HW_RENDER
                         and the calls around it; `SoftwareOnly` refuses them, `vulkan::VulkanHandler`
                         accepts Vulkan on the shell's device: interface table, `set_image`, queue lock;
                         `context_reset` / `context_destroy` run by the session outside the callbacks),
                         core_profile.rs (`CoreId` and one `CoreProfile` per core: consoles, forced
                         options, screen split, HW-render needs and the renderer option (`Renderer`:
                         Azahar Vulkan or Software), save model, how deep its own files go under the
                         game's folder (`save_depth`), the folders under it that are device caches and never sync
                         (`device_caches`, `is_device_cache`: Azahar's `Azahar/shaders`), settings it cannot honour, how it closes the lid
                         (`Lid`: melonDS DS its L2 + Y chord, Azahar none; the controller's L3 + Select
                         is EmuDome's own combo, `docs/combo-tasti.md`), how long its frame counter may
                         stand still before the interface shows E11 (`stall_ms`: 5 s for mGBA and melonDS DS,
                         30 s for Azahar, which compiles shaders on its emulation thread; sent as
                         `GameInfo.stallMs`, held by `gameFlow.ts`'s watchdog), whether it is offered
                         libretro's VFS (`vfs`: Azahar only); nothing matches a core by its name string)
                         vfs.rs (#321: libretro's VFS interface served by the host, v2 (v1 + `truncate`),
                         answered to `GET_VFS_INTERFACE` only for a core whose profile says `vfs`: a game
                         path registered by the session (`Served`, while its core runs) opens as a
                         read-only handle with its own position over the document's descriptor (`ReadAt`,
                         `pread`), from any of the core's threads; every other path a plain file opened
                         exactly as libretro-common's own implementation does (`READ_WRITE` empties,
                         `| UPDATE_EXISTING` never creates, `seek` answers 0); Azahar's cheats files and
                         `sysdata/aes_keys.txt` answered as missing (its `IOFile::GetFd()` would take the
                         handle for libretro-common's own); tested on a fake provider, a save written,
                         reopened, truncated and replaced through it)
                         screens.rs (NDS / 3DS screens composed by EmuDome, #28: `Split` cuts the frame,
                         `compose` places each screen, `touch_at` / `pointer_value` map a touch back;
                         `ScreenSettings` the `screens.*` values, `CustomLayout` the editor's
                         `screens.custom`, `ScreenSession` the layout shown, the swap and the lid,
                         `ScreenStatus` what the interface shows (`phone_placement`: the phone's own placement
                         is in use); `ScreenSession::set_phone_placement`, #134: the touch layout's rectangles
                         (fractions of the whole window, every screen of the console, `main` for GB / GBC / GBA,
                         checked by `placement_fits` against `console_screens`) as `Arrangement::Phone`,
                         placed as given (no `video.aspect` / `video.scale`; `screens.rot` and the swap as a
                         custom layout: each id is the console's screen whose rectangle it is, swapped each
                         screen is drawn in the other's), with an `Inset` (the quick menu open) the screens
                         together scaled uniformly into the room it leaves, never past their size nor
                         stretched, centred across and placed down as the inset aligns a game, the layout
                         cycle refused meanwhile; `phone_start` where
                         the editor starts them with no game: the cycle's first layout, not swapped, as
                         fractions; `ScreenSession::phone_start` over the open game: the layout shown now;
                         `Inset` the window's edges kept clear
                         of the game (quick menu, touch controls), its `between` the room kept between
                         two screens (the phone's strip), and `fit` the game in the rest, centred,
                         against the bottom or the top, or two screens `apart` against both ends;
                         `Layout::scale` (`Scale`, the `video.scale` setting: `Fit` as large as fits,
                         `Integer` whole scales from 1×, `Fill` stretched; whole scales on a computer
                         and as large as fits on a phone by default, #105); `auto` (`Arrangement::Auto`) is stacked in a window taller
                         than wide, side by side otherwise; pure, unit-tested)
                         touch.rs (the touch controls, #29: `ControlId` and the controls each console
                         has (`ControlId::of`), `Layout` / `Layouts` the user's layout per orientation as
                         `touch.tedit` stores it (per device, per console), what a valid one is (each
                         control once, the menu kept, size / opacity limits, hold / turbo on buttons
                         only), `Setup` what the interface reads; the defaults and the geometry are the
                         interface's; pure, unit-tested)
                         save_path.rs (#94: does a core's deepest file fit under the game's folder within
                         the platform's `PathLimits`; checked before the core loads; pure, unit-tested)
                         contract.rs (the Rust ↔ TypeScript contract: ts-rs types and fixtures generated
                         into app/src/generated/, the staleness check; see CLAUDE.md «The Rust ↔ TypeScript contract»)
                         speed_audio.rs (audio off 1×: `audio.ff` mute / resample / WSOLA time-stretch; pure)
                         library/ (game library: identity.rs console, `<console>:<hex>` id from the content,
                         title and NDS/3DS icon; scan.rs folder walk with a path+size+mtime hash cache,
                         the ROM files it skipped counted by reason (`Skipped`: encrypted 3DS,
                         unrecognised; on `library://scan` done, said by L11 only after a folder the user
                         picked, `lib/library.ts`);
                         store.rs library.json, games never deleted, the user's version pins, the
                         games the user separated from their group (`separatedGames`, by content
                         id, #192), the picked Android folders' names (`folderNames`), the user's
                         name for a game («Rinomina», `GameRecord.name`), the other devices' play
                         time by game id (`playElsewhere`, #185);
                         elsewhere.rs the time played on the user's other devices from their library
                         lists on Drive: `merge` (a list read replaces its entries, one unread is kept,
                         one gone drops), `total` (the library shows every device's sum and latest
                         play; a reinstalled device's old list counts as another device); pure, tested;
                         group.rs the regional versions of one game as a family (GBA / NDS code
                         and 3DS product code without the region letter; never homebrew, GB / GBC,
                         hidden games or games the user separated, #192), the version shown: the
                         user's pin, else the one launched last, else the one added first (#102);
                         the rows in a fixed order: Europe, USA, Japan, the other regions, none,
                         then added first (`region_rank`, #192); pure, unit-tested)
                         first_run.rs (first run: its steps, whether to show it; pure, unit-tested)
                         storage.rs («Gestisci lo spazio», #29: sizes walked without following links,
                         the quick saves (`auto.state` / `slotN.state` with their thumbnail and
                         record) and screenshots of every game, the temporary files, and the only
                         deletions the screen makes: picked quick saves and screenshots, the
                         temporary files, a game file inside EmuDome's games folder; unit-tested,
                         every in-game save surviving each)
                         updates.rs (EmuDome updating itself, #44: `UpdateFlow`, `general.updates` auto / ask /
                         off as a state machine, every time passed in; `UpdateStatus` for the interface;
                         Google Play asking first (#209, `with_store_consent`: auto offers like ask;
                         `UpdateStatus.store`: X06 says Play's page opens, #215), a download taken up
                         from an earlier run, a no on Play's sheet or Play's page taking over as «Più tardi», not installed from Play = unavailable, no error;
                         pure, unit-tested)
                         notifications.rs (X03, #32, #386: `Notice` codes + values (saves not uploaded, two
                         versions of a game's saves, played on another device, games found, update ready,
                         news, a part not working `ProblemPart`), an open matter (`Matter`: one per
                         matter kept, settled by `resolve` / `settle` once it is over), `remove` /
                         `clear_read`; `Notifications` newest
                         first, at most 100, a newer kind kept unlisted; `Store` on
                         `<app local data>/notifications.json`, `$schema` 1, write_atomic, unreadable
                         never written over; unit-tested)
                         news.rs («Novità», #209: every version's notes from `release-notes.json` at the
                         repo's root, read at build time (`include_str!`), newest first, `ReleaseNotes`;
                         `announce`: whether a start tells the new version in X03 (once per device, not on
                         a fresh install, `general.news`), the marker `<app local data>/news/told`
                         written with write_atomic, unreadable never written over; the tests hold every
                         entry complete, within Play's 500 characters, and this build's version there)
                         close_flow.rs (closing with a game open: the state machine; pure, unit-tested)
                         game_key.rs (`GameKey`, the one identity of a game: the library's content id;
                         saves in `saves/<console>/<hex>/` (`GameFiles`), settings `game/<console>-<hex>.json`)
                         migration.rs (the one-time move of saves named by ROM file stem and settings named
                         by path hash to the key: facts from the library only, copies in `migration-70/backup/`,
                         `migration-70/report.json`, marker `migration-70/done`; and, by the same rules, of
                         the screenshots named by ROM stem, `run_screenshots`, `migration-85/`; unit-tested)
                         screenshot.rs (screenshots keyed by the game, #85:
                         `saves/screenshots/<console>/<hex>/<YYYY-MM-DD_HH-MM-SS>.png` in the device's local
                         time at the shot (#158: `local_offset`, the system's zone through jiff; the name
                         from a time and an offset, pure, tested; older files keep their UTC names; the
                         interface dates them by the file's time, never the name), outside the game's
                         saves folder (not synced, not in a core's path budget); listing, plain-name check)
                         quick_slot.rs (each game's quick slot, #110: `quick-slot.json` in its saves folder,
                         `{ "$schema": 1, "slot": n }`, synced with the saves (not a quick save for
                         `cloud.squick`); read when the game opens (`restore`: none or unreadable = slot 1,
                         an unreadable file left as it is), written by the session's I/O worker at every
                         move (`Command::SetQuickSlot`); clamped to 1–10 (`LAST`, the largest
                         `saves.slots`: «Rendi rapido» reaches slot 10, the shortcuts cycle 1–9);
                         unit-tested)
                         cover.rs (#85: a cover from the user's image or a screenshot: PNG / JPEG / WebP at
                         most 16 MiB and 8192 px a side, EXIF orientation applied, the 2:3 `CoverView` the
                         interface chose, the spare space the image blurred and dimmed, 600 × 900, JPEG 90,
                         no metadata; pure, unit-tested)
                         data_move.rs (the one-time copy of the old identifier's data folders to the new
                         ones, #90: copy + fsync + size/MD5 check per file, the old folders only read, a stamp
                         per new folder until `migration-90/done`, a new folder with data of its own never
                         written over, `migration-90/report.json`; unit-tested)
                         bios/ (the user's own BIOS / firmware, `bios.*`: mod.rs slots, check by size + MD5
                         / firmware header / DSi footer (identification only, never a source), assess,
                         status, plan; one table per core in bios/<core>.rs with its policy (melonDS DS:
                         native system files, DSi mode, DS-menu boot); files.rs probe and the copy into
                         the core's system folder via write_atomic; pure, unit-tested)
crates/emudome-platform  EVERYTHING that depends on the operating system or the form factor, one module per OS
                         (desktop.rs shared by the desktops): the main window (create_window), the file
                         picker (pick_file), the image picker (pick_image: read at most a limit, on every
                         system), logs, core paths, the external surface, the old identifier's
                         data folders (old_data_dirs: beside the new ones on desktop, none on Android),
                         paths.rs (how long a path this process can create: `path_limits`, Windows long
                         paths for the process and the `LongPathsEnabled` policy, read only);
                         storage.rs (`disk_space`: the room on a path's volume, fs2, every system; E13),
                         `open_folder` / `OPEN_FOLDER` (a folder in the system's file manager: Explorer,
                         xdg-open; none on Android), `CONTENT_LINKS_DIR`,
                         `move_to_background` (Android's back at the shell's root: `SystemBridge.moveToBack`;
                         false on the desktop), `set_immersive` (Android's system bars hidden while
                         a game is open, `SystemBridge.setImmersive`; nothing on the desktop);
                         android/ is the Gradle library (Kotlin NativeSurface: SurfaceView under the WebView;
                         SystemBridge: the back button, the launch intent's game, `content://` documents,
                         the folder / file / image pickers and the tree listing (#47);
                         GamepadInput: the controllers' key / motion events and device list, and their vibration
                         (`rumble`, #262: `InputDevice.getVibratorManager()` from Android 12, `getVibrator()` before);
                         CloudBridge: the Drive sign-in (#137); UpdateBridge: Google Play's in-app
                         updates (#209, `com.google.android.play:app-update`, blocking calls from the
                         updater thread) and `openStore`, EmuDome's page in the Play Store (#215);
                         SyncNotifications + SyncService: the saves going up as notifications (#195:
                         the push's foreground service, type dataSync, a failure per game with
                         «Riprova», `POST_NOTIFICATIONS` asked once, at the first start; the channels' names in res/values*);
                         jniLibs: only the cores.lock files from cores/android/<abi>/, sha256-checked);
                         pads/ (the controllers, #47: `PadSource` (open / poll / read / rumble), `PadEvent`,
                         `PadReading` (buttons by position, six axes in SDL's ranges), `PadDevice::rumble` (the pad
                         has a motor); sdl.rs SDL3 on the desktop (`SDL_RumbleGamepad`); android.rs the JNI side of
                         GamepadInput.kt, and its `rumble` (#262: `GamepadInput.rumble` from the controller thread, the
                         pad's own vibrators only, `PadDevice::rumble` true when the device reports one, never the
                         phone's vibrator); android_map.rs Android's key
                         codes and axes as positions, the right stick / triggers layout from the motion
                         ranges, the pads' state, and the vibration's maths (`motor_amplitudes`: strengths
                         0..=65535 to amplitudes 1..=255 for the two vibrators, the stronger of the two for a pad with
                         one, on / off from a quarter of full without amplitude control; `rumble_duration`): pure,
                         tested on every system),
                         content.rs (games as `content://` documents, opened without a copy: the
                         provider's file descriptor kept open for the session and read through
                         duplicates of it; a link `<cache>/content/<fd>/<name>` → `/proc/self/fd/<fd>`
                         names it, and is the path a `need_fullpath` core is given (served through the
                         VFS, or opened by the core when it reopens); the listing of a picked tree parsed;
                         pure parts tested), `read_at` (a positional read: `pread`, `seek_read` on
                         Windows; the VFS's game reads, #321),
                         updater.rs (#44: Tauri's updater plugin on the desktop, registered only when built
                         with `EMUDOME_UPDATER_PUBKEY`; check / download / install; Android (#209): Google
                         Play's In-App Updates through UpdateBridge.kt: the user's «Aggiorna l'app» opens
                         EmuDome's page in the Play Store (#215: an update installed in front ends the
                         app on One UI), the flexible flow only for a download already under way;
                         Play's answers read in play_update.rs (pure, tested on every system; the versionCode read back as
                         `x.y.z`); `STORE_ASKS_FIRST`),
                         log_file.rs (every log line also into `<app local data>/logs/emudome.log`, written
                         by the `emudome-log` thread, never by the thread that logs; bounded),
                         `save_file` (the save dialog), `shipped_cores` (cores.lock's shipped cores, for
                         the licences page; `core_shipped` for the lookup: in a debug build also a
                         platform entry marked `ship_debug` (an entry of a shipped core), which only debug APKs package and a desktop
                         debug build finds in `cores/`; no installer carries it, `cores.mjs check` holds it),
                         cloud.rs (what the Drive sync needs from the system: `open_url` (the system
                         browser; Android an `ACTION_VIEW` intent), `device_name`, the credential store (`keyring`: Windows Credential
                         Manager, Linux Secret Service over zbus) under the service `it.domehub.emudome`;
                         Android and macOS answer `Unsupported` there; `SIGN_IN_FLOW`: the desktop's
                         loopback, Android's system flow (`authorize` / `clear_token` from Google Play
                         Services, `grant_kept` / `keep_grant`, `root_certificates`, #137),
                         `haptic` (a touch control's press: Android `SystemBridge.vibrate`, the
                         `VIBRATE` permission of the library's manifest; nothing on the desktop),
                         notify.rs (#195: the saves going up as system notifications, the texts handed
                         in: Android's ongoing one and failures, Windows' failure toasts (WinRT, the
                         installer's AppUserModelID), nothing on Linux yet; `listen` hears «Riprova»;
                         #386 part 2: a notice of the notification centre as a Windows toast (`notice`:
                         title, text, the game as attribution, its cover as the logo and its latest
                         screenshot on top, its action's button; `keep_notices` takes away those no
                         longer unread; `Activation::Notice` back to the app, `notifications://pressed`
                         to the interface), asked by the interface's NoticeBanners when a notice
                         arrives with the window not in front (`notifications_toast`, systemNotice.ts;
                         saves not uploaded keep #195's own); `NOTICES` false on Android, not built)
crates/emudome-sync      Google Drive sync (Trello #20), no OS code: oauth.rs (PKCE S256, the authorization
                         URL, code exchange, refresh, revoke; the client id and secret are build-time
                         values, `option_env!("EMUDOME_GOOGLE_CLIENT_ID" / "..._SECRET")`, none = sync not
                         configured), loopback.rs (the redirect on 127.0.0.1:<random port>, state
                         checked), auth.rs (`Auth`, two flows: `Auth::new` the loopback, refresh token
                         in a `SecretStore`, access token refreshed in memory; `Auth::with_system` the
                         system's (`SystemAuthorizer` hands out access tokens, the store keeps only
                         `GRANT_MARKER`, a token used 50 min, a 401 clears it); sign-in / sign-out),
                         http.rs (reqwest 0.12 + rustls/ring, HTTP/1.1, the system's root certificates, or the
                         ones handed over: `client_with_roots`, Android; connect 10 s, an idle
                         connection kept 15 s only, TCP keep-alive; `upload_client` keeps no
                         connection), drive/ (`DriveApi`; rest.rs Drive REST v3:
                         multipart up to 5 MiB, resumable chunks of 64 MiB above, each streamed
                         1 MiB at a time (the progress and the X follow each piece) on a client with
                         no read timeout, a chunk that stops moving for 60 s resumed; each attempt of
                         a small request has its whole answer within 15 s (`ANSWER_TIMEOUT`); a
                         multipart body goes up in 4 KiB pieces on a new connection and has no total
                         time: it is lost only when the connection takes no piece for 15 s, or when
                         the answer has not come 15 s after the last piece (plus the time the body's
                         last 256 KiB took to be taken, for what the buffers still hold; the pieces
                         taken are what is measured, not the bytes on the wire), so a slow line that
                         keeps moving goes on as long as it takes; a download has its head within
                         15 s, then its body may not stop for 60 s; a request with no answer is
                         tried again on a new connection, at
                         once after a timeout, each retry logged with its cause; a folder or new file
                         whose answer was lost looked for before it is made again; 5 attempts,
                         401 → new token,
                         `download_to` streamed to the disk, `list_all` (every app file in one listing),
                         `list_in` (the children of up to 40 folders in one query, each file with its `parents`: `plan`
                         walks a game's tree one level per call, so a tree costs about its depth in calls, not one per
                         folder, always read from Drive as it is now), `trash`, `find_tagged` (folders by an appProperty, anywhere), `rename`;
                         stoppable.rs `Stoppable`, a `DriveApi` whose call under way ends at once
                         when a flag is set (the pull before launch's «Gioca senza aspettare»);
                         fake.rs `FakeDrive` in memory with failure injection and hanging calls), index.rs (the sync
                         index `<app data>/sync/index.json`: last synced md5 / Drive id per file, the
                         device id, EmuDome's folder (`root`: its id and name; another folder forgets
                         the base in the same write); write_atomic, unreadable never written over;
                         `SyncIndex` is a handle, its clones share the one copy in memory, each call
                         locks it only for itself and a change is written from that merged state, so
                         it is never held across a Drive call and two games' entries never overwrite
                         each other; `structure()` is the gate held while a folder on Drive is looked
                         for or made, never during a transfer),
                         root.rs (EmuDome's folder on Drive: tagged `emudomeRoot` = `1`, found anywhere
                         (moved, renamed on Drive), the user's name (default «EmuDome», trimmed, not
                         empty); `resolve`: the remembered id while tagged and not trashed, the older
                         versions' `EmuDome` in «My Drive» for a device whose base was made there, a
                         tagged folder (the oldest), that `EmuDome` untagged (tagged where it is), else
                         made only when writing (`Want::Write`); a lookup (`Want::Look`) never
                         remembers a folder the index does not have yet, so a listing never answers
                         the folder question; `candidates` / `choose` / `create` / `rename`;
                         data-survival tests on `FakeDrive`), layout.rs (#186: the folders under it
                         named for the user: `Game Boy Advance/<title>/` for a game's saves (`Title (2)`
                         for another game of the console with that title, «Game» with `untitled` until
                         a title is known), `games/Game Boy Advance/<title>.<ext>` for the game files;
                         the key only in appProperties (`gameKey`, `console`, `gamesConsole`, each with
                         `root` = EmuDome's folder id), every folder found by them in one query, never
                         by name; a folder keeps its name when the title changes; `migrate`: the older
                         `gba/<hex>/` and `games/gba/<hex>.<ext>` tagged then renamed in place (same
                         ids, titles from the library, the devices' lists, the game files), EmuDome's
                         folder marked `layout` = `2` last; data-survival tests on `FakeDrive`),
                         decide.rs (the
                         conflict rule: none / push / pull / conflict, pure, tested exhaustively),
                         marker.rs («in use on <device>»: appProperties of the game's Drive folder,
                         three phases, #195: open (heartbeat 2 min, stale after 10: free), closing
                         (written once the game's thread ended, before its push, with the push's
                         bytes, refreshed while it runs, at least every 30 s; removed when the push
                         went through; silent for 2 min: not uploaded) and not uploaded (the push
                         failed or the settings left it for later; never stale, cleared by a push
                         or a sync of that game); the phase in keys of its own tied to the beat, so
                         an older build sees the four `inUse*` keys as before; only this device's
                         marker or none is ever turned to a phase after the close; `in_use` pure,
                         tested), sync.rs (`Area` (a game's saves folder ↔
                         its folder found by layout.rs, settings ↔ `EmuDome/settings/`; `EmuDome/` is
                         the folder root.rs finds, whatever its name and place; the index keeps
                         logical paths `<console>/<hex>/<file>`), `Syncer`: plan,
                         pull before launch, push after exit, conflicts resolved keeping the other side
                         under `conflicts/` (or both sides, «Tieni entrambe»), `cloud.squick`'s quick
                         saves filter, a cancel flag and a progress callback, the library list
                         `EmuDome/library/<device id>.json`; a game's `Area::core` is the core that plays it,
                         and its device caches (`Azahar/shaders/`) are neither pushed, pulled nor deleted and
                         are no saves (`is_game_save`: `DriveTree::save_folders` / `has_saves` ask it, so a game
                         with only cache files on Drive has no saves there); what an older build put on Drive is
                         put in Drive's trash once, by `plan` when `list_tree` finds it (`clean_caches`: the folder
                         at the cache path, one call, never nand / sdmc / sysdata; a failure is logged and tried
                         again at the next sync), and every index entry under a cache path is dropped in one write
                         (`SyncIndex::remove_many`), found on Drive or not; a game that has nothing local and no
                         saves on Drive is not planned by the sync at start, so its cache waits for its next sync; a local file
                         that is gone between the plan and the push (`NotFound`) is skipped with a log line, the
                         run goes on, any other read error still ends it;
                         data-survival tests on `FakeDrive`), service.rs (#31: `CloudService`, the sync as
                         the app runs it, no Tauri: `pull_game` / `skip_pull` (G03's «Gioca senza
                         aspettare»: the pull ends at once, a Drive request under way abandoned, a
                         local file being written finished first, nothing of it left running once
                         the game opens), `claim` / `heartbeat`; the runs on one game (its pull, push,
                         heartbeat, resolution, «Sincronizza») go one at a time, each part of the sync
                         (a game, `settings`, `library`) with its lock and a run on another game never
                         waits for it: a pull of a game waits for that game's push under way (logged
                         once with what it waits for, and for how long) and «Gioca senza aspettare»
                         ends the wait at once; a change of EmuDome's folder (`choose_folder`,
                         `create_folder`, `skip_folder`) waits for the runs under way and holds the
                         new ones back; `sync_all` takes each part for its own step, not the whole
                         run; the games list, the launch check and the status only read the index,
                         `push_running` (the open game's flushed saves, marker and pending kept),
                         `push_after_exit` (the marker «closing» then gone, or «not uploaded» when
                         the push fails or the settings leave it; its start and end on `cloud://push`,
                         `PushEvent`) and `push_again` (the bar's «Riprova»), `skip_next_pull`
                         (the launch wait's «Gioca senza aspettare»),
                         `mark_pending` + `push_game` / `push_pending` (a game stays pending in
                         `<app data>/sync/state.json` until a push goes through; a push that sent
                         something (after exit, running, «Riprova», pending, one game's «Sincronizza»)
                         also moves `CloudStatus.last_sync` before the status is told, one that failed
                         or sent nothing does not), `sync_all` / `sync_start`,
                         `games` (one `list_all` + one download per device's library list, a few at a
                         time, never one per game; its rows kept; the other devices' lists told as
                         `Notice::OtherDevices`, also by `read_other_devices` after the sync at start,
                         #185) / `game_row` (a row after an action,
                         from those rows, no Drive call, #187) / `upload_game` (quota checked) /
                         `download_game` (temp file, MD5, free name) / `remove_game` (Drive's trash),
                         `cancel` (the X of a sync or a game
                         file: stops before its next file or chunk, nothing half written; `games` /
                         `folders` end after `LIST_TIMEOUT` with `cloudTimedOut` and never wait for a
                         long run's index), `Prefs` / `Moment` (each automatic moment its own setting,
                         all waiting while the network is metered with `cloud.swifi`: `Prefs.reach`, `Reach`
                         `Open` / `Held` / `Offline` from `reach(Connection, wifi_only)`, pure, tested; with no
                         network at all (`Offline`, whatever `cloud.swifi` says) the pull, the in-use check
                         and the marker's claim are skipped at once with a log line, `heartbeat` reading
                         its `Prefs` at every beat; the push after exit is still tried), `conflict` / `resolve`, the
                         folder question (`ask_folder` raises `chooseFolder` after a sign-in with no
                         folder remembered, `ask_folder_at_start` at a start where it was never
                         answered; nothing is pulled or pushed while it is open; `folders` /
                         `choose_folder` / `create_folder` / `skip_folder` (remembers the folder
                         found, else makes «EmuDome»); `rename_folder`), every Cloud DTO;
                         `game_saves` (#190: the game details' Cloud row from `state.json`, its last
                         push per game `pushed`, else the sync index; no Drive call; `game_saves_row`
                         pure) and `sync_game` (one game's saves both ways, the sync's X); tests on
                         `FakeDrive`)
app/src-tauri            Tauri shell: lib.rs (wiring only: modules, `AppState`, the per-game hooks, setup, the
                         command list, `blocking()` for heavy commands), game_session.rs (`GameSession`: the
                         open game and what lives as long as it does, open / take / close / abandon; exit-path
                         tests on `FakeCore`), game.rs (opening a game, `close_game`, `abandon_game`),
                         commands.rs (the one-line in-game commands, `key`), protocol.rs (the `emu://` scheme:
                         one route per resource, unknown paths 404), events.rs (every event name),
                         input_display.rs (#242: `input_display_watch(on)`: while on, a thread polls the open game's merged
                         input every 8 ms through `emudome_core::input_display::Gate` and emits `emu://input-display`;
                         a new turn on ends the older thread; a closed game sends nothing; tested),
                         hotkeys.rs (`HotkeyRunner`: the shortcuts of the pads and of the keyboard carried out,
                         one hold shared by both), screens.rs (the open game's `ScreenSession` carried out:
                         the renderer's layout, `emu://screens`, the lid chord pressed on the core, the
                         `screens_*` commands, `screens_set_phone` (the phone's placement of the open game,
                         empty withdraws it, with the inset it is fitted in: one renderer message) and `screens_phone_start` (where the editor starts it, which
                         replaced `screens_preview`); the webview canvas gets its placements from
                         `screens_placements`), tuning.rs (developer / bench knobs from the environment),
                         window.rs (the app's names for emudome_platform::create_window, and
                         `video.window` / `video.winsize` carried out: the mode at startup and on change,
                         the size only for an open game, `size_target` / `inner_size` pure and tested),
                         background_pause.rs (`general.bgpause`: the page's blur / focus through
                         `window_focus`, Android's suspend / resume; pauses and resumes only its own pause),
                         startup.rs (`startup_game`, and `startup_last_game` for `general.start`),
                         video.rs (wgpu; `GpuService`, one per app, opened on `video.api`'s backend at
                         startup (`GraphicsApi`; none there: wgpu's choice and `graphicsApiUnavailable`),
                         owns instance / adapter / device for
                         the whole run: surfaces attach and detach on it, a 3DS game leases the device
                         (`VulkanLease`) and the device is never remade under it; every submit and present
                         holds its queue lock), gpu_interop.rs (the one module under wgpu: wgpu-hal / ash,
                         the device opened with what a 3DS core uses (`open_device_for_cores`), the core's
                         image as a texture, raw barriers), hw_render.rs (a Vulkan core's frames: GPU copy
                         of the core's image into a game texture, readback into `Shared::frame`;
                         `headless_setup` for `examples/headless_gpu.rs`),
                         audio.rs (cpal), gamepad.rs (the controller thread on emudome_platform::pads,
                         the same on every system; it also carries the game's vibration to the pad last played
                         that has a motor, `pad.rumble` read with the other `pad.*` values, logged as
                         `rumble: first vibration sent to <pad>`), commands,
                         settings.rs (settings commands, file locations, settings://changed; `settings_preset_plan` /
                         `settings_preset_apply`: the preset's changes for the confirmation, then written in one go),
                         effects.rs (screen effects: built-in .slangp presets from effects/, fx.* → renderer,
                         emu://effect-error), video.rs runs them through librashader (native path only)
                         bios.rs (bios_choose / bios_status, per-core system folder
                         `<app local data>/system/<core>/` for cores with a BIOS table, emu://bios-fallback)
                         theme.rs (Scuro / Nero / Chiaro: EMUDOME_THEME, else general.theme, else the system)
                         closing.rs (the close flow carried out: worker, emu://closing, exit when saved)
                         health.rs (what is not working: ErrorCodes per part, emu://health, diagnostics)
                         storage.rs (E13, #29: `storage_status`, the room on the data folder's disk and
                         whether it is low: under 500 MB; `None` when the system does not say;
                         «Gestisci lo spazio»: `storage_breakdown`, `storage_quick_saves`, the
                         `storage_delete_*` / `storage_clear_temp` / `storage_remove_game` deletions,
                         `storage_open_folder`)
                         notifications.rs (X03: the store of emudome_core::notifications, the
                         notifications_* commands (`_remove`, `_clear_read` too), notifications://changed;
                         `record`, `resolve`, `settle` and `offer_update` run one at a time, in order, on
                         the `emudome-notices` thread (`Serial`: a record never swaps with its resolve),
                         `record_now` on the caller's (news.rs); the store is managed before the health,
                         which records into it from the start;
                         recorded by cloud.rs (saves not uploaded, two versions; settled when the status
                         no longer lists them), library.rs (games a scan EmuDome started added, never the
                         user's own scans, `by_user`; added up in the unread one, its id kept; a game played on a device
                         already known for a minute or more, `played_more`), health.rs (a part not
                         working, settled when it works), updates.rs, news.rs; a controller connected is
                         a toast only, #386)
                         news.rs (#209: `news_list`, every version's notes; at each start, off the setup's
                         thread, `Notice::News` for a new version as emudome_core::news decides, then
                         the marker)
                         cloud.rs (Google Drive: the account in the system's flow (`SIGN_IN_FLOW`: the
                         refresh token through emudome_platform::cloud's credential store, or
                         Android's `PlayAuthorizer` + `GrantStore`), the `cloud_*` commands, the `cloud://` events, the
                         `cloud.*` settings read into `Prefs` (`emudome_platform::cloud::network`: `Network`
                         `None` / `Unmetered` / `Metered`, Android's active network and its
                         `NET_CAPABILITY_INTERNET` / `VALIDATED` / `NOT_METERED`, the desktop always
                         `Unmetered`, mapped to the sync's `Connection` with `cloud.swifi`); the game flow's hooks, each as its
                         setting says: `before_launch` (`cloud.spull`: pull in the open's thread, then
                         pending), `heartbeat_hooks` (the marker while the game runs), `after_exit`
                         (`cloud.spush`: the push once the exit writes are done, in the background,
                         counted in `pushes_running`: quitting hides the window and waits for it up
                         to `close_flow::PUSH_GRACE`, 60 s, closing.rs; not on Android yet),
                         `cloud_game_push` (the bar's «Riprova»), `cloud_skip_next_pull`,
                         `push_running` (`cloud.sbg`, Android going to the background: the open
                         game's saves once its flush is on the disk; and every `cloud.speriod` while
                         it runs, `start_periodic_push`), `startup` (`cloud.sstart`: pending pushes,
                         settings, library list; after a sign-in with no folder remembered it waits for
                         the folder question: `cloud_folders`, `cloud_folder_choose` / `_create` /
                         `_skip`, then the sync at start), `cloud_folder_rename`, `cloud_folder_open`
                         (the folder on the Drive website in the system browser; on Android an
                         `ACTION_VIEW` intent, Drive's app; `opensLinks`; `cloudLinkNotOpened`),
                         `cloud_game_saves` (the game details' Cloud row, no Drive call) and
                         `cloud_game_sync` (that game's saves both ways, refused while it is open))
                         push_notices.rs (#195: the pushes' starts, progress and ends, and whether
                         EmuDome is in front, into `emudome_sync::notices` (the decision, pure),
                         its actions to `emudome_platform::notify` with the interface's words
                         (`cloud_notice_texts`, sent by useCloudEvents); «Riprova» pushes again)
                         updates.rs (#44: `UpdateFlow` carried out on the `emudome-updates` thread,
                         updates_status / _check / _later / _install, `updates://changed`, the
                         `updateReady` notification; installing refused while a game is open; Android
                         through Google Play, #209: Play's refusals as `updatePlayFailed`)
                         about.rs (#44: the licences page's rows from Cargo.toml + cores.lock +
                         THIRD_PARTY.md and their packaged texts, about_export_log through the save dialog)
                         dirs.rs (the data folders: Tauri's, EMUDOME_DATA_DIR, or the old identifier's for a
                         run whose copy did not finish), data_move.rs (that copy, first thing in setup)
                         library.rs (library commands, background scans, library://scan and library://changed,
                         play time (counted only while the core runs: `play_clock.rs`, a pure `Stopwatch`
                         fed by a `Sampler` thread from `Stats::paused`, which every pause source sets
                         through `Command::SetPaused`: the user's, the quick menu, toolbar overlays,
                         `general.bgpause`; every device's total in the rows, each device's share for the
                         details, `apply_other_devices`, #185), covers on emu://cover/<id>, library.watch with notify on desktop, Android's
                         picked document trees walked through `PlatformDocuments` (#47); user
                         covers made by `emudome_core::cover` and written with write_atomic as
                         `covers/<console>-<hex>.user-<rev>.jpg`: the picked image kept in memory on
                         emu://picked/<token>, a game's screenshots listed and served on
                         emu://screenshot/<console>-<hex>/<name>, #85)
                         touch.rs (#29: touch_layouts / touch_set_layouts (C06's «Salva»: the layout of each
                         orientation given (portrait, landscape, or both; one not given kept as stored)
                         into `touch.tedit` and its screens into `touch.tscreens` (#134: its own
                         key beside it, console level, per device, never synced, so older builds read
                         `touch.tedit` untouched; `Layouts::read` joins the two) at the console's level,
                         each given orientation's `touch.tport` / `touch.tland` to `custom`, all in one
                         `Settings::set_many` write; one invalid layout refuses the whole save; over
                         an open game of that console whose placement is drawn swapped, the swap then
                         ends, the picture kept, #179: `ScreenSession::placement_saved`),
                         touch_stick (the Circle Pad), haptic)
                         contract.rs (test only: the shell's DTOs generated into app/src/generated/app/)
app/src                  Vue interface, placed as «Interface structure» says: main.ts, App.vue (the root),
                         emu.ts (typed bridge, its types from generated/), generated/ (written by the Rust
                         contract tests, never by hand), nav.ts (controller/keyboard focus navigation),
                         components/<feature>/ one folder per feature: shell (AppShell: rail + sections,
                         outside the game; on the phone PhoneTabBar upright, the rail as a column on the
                         camera's edge on its side, lib/phoneLayout.ts decides, #29), storage (E13's
                         StorageWarning, phone only; StoragePage «Gestisci lo spazio», its
                         SpaceCard, StorageGameRow, QuickSavesChooser, ScreenshotsGallery,
                         StorageConfirm; storage.ts the pure decisions, tested), library,
                         details (#120: the hero and three tabs, tabs.ts; «Impostazioni · n» only while the
                         game has settings of its own, useGameOverrides, each row «Senza: …» from Rust's
                         `GameOverride.without`; «Salvataggi» opens with GameCloudRow (cloudSavesRow.ts,
                         useGameCloudSaves); «Informazioni» DetailsInfo with GameDriveFile; the tab row
                         sticky, a change of tab keeps the page, `keptScroll`), saves, settings, controls,
                         quick-menu (#381: the pause as tabs, `PAUSE_TABS` / `PHONE_TABS`; a computer's a column as
                         tall as the window at its right edge, the game beside it, not dimmed: the game's name, «Torna
                         indietro» (ScrubBar), Gioco / Immagine / Audio / Controlli / Salvataggi, the foot «Chiudi il
                         gioco» · «Riprendi», where the focus starts; the phone's tabs at the top, its foot (PhoneHome)
                         the strip Accelera · Silenzia · Cattura · Chiudi and Salva · Carica · Riprendi, upright the
                         sheet in the touch controls' band (the inset they set is kept, the game does not move) when
                         it fits; on a computer each entry that has a shortcut shows its key at its right,
                         `hints.ts` `menuHints`: the keyboard's with mouse and keyboard, the controller's combo with a
                         controller, none on touch; «Tutti i tasti» is a tool that resumes the game with the key
                         table shown; the rows G10 sets at once, not «in prova», each at a scope of its own
                         through `useScopedRows`: the device's at «Tutti i giochi» (`DEVICE_ROWS`, `touch.tvib`)
                         and the open game's at its Game level (`GAME_ROWS`, `useGameSettings`: the game's volume `audio.vol`, #379, first on
                         the Audio tab on a computer and on «Gioco» on the phone, the search opening it there; a DS game's
                         `touch.tbpad` «Schermo sotto come touchpad», #244)),
                         key-table (G12, #218: KeyTable, the keys of the game over the game on a computer, shown at
                         every start unless `pad.keytable` is off; F10 shows and hides it, its × hides it for this
                         game; the title bar moves it, any corner resizes it (its list shrunk to fit, never a scrollbar: useFitZoom), the arrow collapses it to the bar, all
                         kept in `pad.ktplace` as fractions of the window when the drag ends; hidden while the quick
                         menu is open; never takes the focus or a press meant for the game; useKeyTable the state,
                         useKeyTableGroups what is listed (keyboard: «Gioco» from `console-buttons.json` and the
                         keymap, «Scorciatoie» from `KEYBOARD_SHORTCUTS`; controller: its combos),
                         useKeyTableBox the drag, keyTableGeometry.ts / keyTableRows.ts pure, tested),
                         input-display (#242: InputDisplay, the buttons and sticks the core reads drawn over the game on a
                         computer for streaming, in the touch controls' «Fumé» colours, one drawing per console
                         (inputDisplayLayout.ts, the buttons from `console-buttons.json`); shown at every start when
                         `pad.inputdisp` is on, F8 shows and hides it, its × hides it for this game; moved by its title
                         bar and resized by any corner with the key table's box (`useKeyTableBox`, `keyTableGeometry.ts`
                         with `BoxLimits`: it keeps its console's shape, inputDisplayBox.ts), kept in `pad.idplace`;
                         hidden while the quick menu is open; never takes the focus or a press meant for the game;
                         useInputDisplay the state: it asks Rust for the input (`input_display_watch`) only while it is
                         on screen and reads `emu://input-display`; pure parts and the component tested),
                         toolbar (#245: ToolbarLayer, per game on a computer: GameToolbar, a slim glass bar over the
                         game with one toggle per overlay panel (key table, input display) and the game's tools, each
                         icon + words + its key as a Kbd read from `KEYBOARD_SHORTCUTS` (the icon alone with a tooltip
                         when the words do not fit or the bar is vertical), «Altro» holding what is not pinned; the list
                         is `toolbarTools.ts` (its ids are `pad.tbtools`' options, held by a test); a tool calls what
                         its shortcut or the quick menu's entry calls (useToolbarTools: the session's methods, the
                         screens' commands, F2 / F3 / Backspace sent with `emu.key`), «Salvataggi» and «Velocità» hang
                         the quick menu's own QuickSaves and SpeedPicker in a popover; `pad.toolbar` always / hover /
                         never (hover: the 6 px strip along its edge or the bar itself brings it up, 2 s after the
                         pointer left it goes, 2 s at the start), `pad.tbedge` top / bottom / left / right (dragged to
                         the nearest edge, `toolbarGeometry.ts`), `pad.tblock`, `pad.tbtools`, all per device and
                         computer only; its right-click menu changes them; a panel, «Altro» or the menu open pauses the
                         game and gives the interface the input like the quick menu (`GameSession.setOverlay`:
                         `set_paused` then `set_menu_open`); never takes the focus: its buttons are out of the tab
                         order and a press on it stops there),
                         game (GameCanvas: webview mode, the game flow,
                         useScreenStatus: the open game's `ScreenStatus` from `emu://screens`,
                         LidClosedCard: G15 «Coperchio chiuso»),
                         touch (#29: TouchLayer, the touch controls over the game (App.vue, a touch screen):
                         the layout of the console and orientation (touchLayout.ts: the defaults anchored
                         to the window's edges, the geometry, the 8 px grid, the edges kept clear of the
                         game: the band at the bottom in portrait, the side columns in landscape; DS /
                         3DS: the safe top, the band and the L / menu / R strip between the screens
                         upright, the camera's edge on the side), the two styles «Fumé» / «Contorno»
                         (skins.ts, `touch.tskin`: ButtonVariant.PadSmoke / PadOutline colour the shape
                         PadShape.vue draws in each button's box; the d-pad one cross, padGeometry.ts),
                         tap / hold / turbo
                         (touchPress.ts), `touch.topac` / `thapt` / `thide` / `tpad`
                         (touchVisibility.ts); TouchEditor C06 over the game (from G10, the phone's
                         «Altro › Modifica la disposizione» and the `touch.tedit` row; the game
                         screens are its elements too, #134: C09's ScreenFrame, placeholders on the
                         theme's flat ground with no game, the game itself placed live over one
                         (`placement` + `inset`), each frame the console's screen it names, swapped
                         or not (`asShown`); nothing picked at first, «Altro» the layout's tools in
                         fixed places and then the picked element's; editorScreens.ts their geometry, useStartScreens
                         where they start (`screens_phone_start`); useTouchEditor the state (a finger on a screen useScreenGesture),
                         editorHistory.ts undo / redo, orientationDrafts.ts one draft per orientation
                         (kept across a turn, both saved by one «Salva», the hint to turn the phone),
                         editorToolbar.ts what fits and what goes into «Altro» and which tools a screen
                         has); the touchpad (#244: TouchpadLayer draws it under the controls, a part of the
                         screen that takes one finger as a relative stick, StickRing under the finger (the
                         Circle Pad's ring, shared with TouchStick); touchpad.ts the pure part: the landing
                         point is the centre, a dead zone of 10 px, a full lean at 52 px, 8 d-pad directions
                         (GB / GBC / GBA / NDS) or the analog stick (`padMode`: 3DS), `padRegions` where it
                         is, from the game's own placements (`emu.screens.placements`, read by usePadRegions
                         in the room the controls keep): upright, the room above (and below) a GB / GBC / GBA
                         game when `touch.tfree` is on (default), a DS or 3DS game's bottom screen when the
                         game's `touch.tbpad` is on (default off; then `TouchLayer` emits `stylusOff` and
                         App.vue takes the stylus off for the game; on the 3DS the pad is the Circle Pad);
                         on and off with the drawn controls; its
                         directions go through `useTouchPlay.setPadDirs`, merged with the d-pad's); E14
                         ControllerLostDialog / useControllerLoss (controllerLoss.ts the rule); all the
                         pure modules tested),
                         screen-editor (C09, Trello #28: ScreenEditor over the game at its real size, from
                         G09 and from the `screens.custom` row; a row with no console it has layouts
                         for asks for one first, settings/LayoutConsoleChooser + layoutEditors.ts, #111,
                         for C06 too; from Settings the theme's flat ground as C06, the snapping grid
                         not drawn; the panel keeps the side it opened on unless the selected screen
                         would be wholly under it, never moved by «Parti da»; useScreenEditor the state,
                         the live preview at the Session level and the steps; screenEditor.ts the
                         geometry, pure, tested),
                         first-run (FirstRun, 4 steps, once per device: marker `<app local data>/first-run/done`,
                         src-tauri/src/first_run.rs), cover (GameCover; L12 CoverPicker: CoverChoices,
                         ScreenshotGrid and «Adatta la copertina» CoverCrop, its geometry coverCrop.ts,
                         pure, tested; CoverCropDialog for the screenshot toast's «Usa come copertina»,
                         useCoverRequest), toasts, closing (the loader while a game closes),
                         cloud (#31, #190: CloudView, the Cloud section signed out (CloudSignedOut:
                         from the top, the sign-in then CloudHowPoints) / in: CloudHeader «Sincronizza
                         ora»; CloudStatusCard the saves' status from local data only (what moves, «2 di
                         3 giochi», «Annulla»; or «Salvataggi al sicuro», the last update and
                         `CloudStatus.syncedGames`), its line Google Drive · folder with «Gestisci»
                         (CloudManage, a sheet on the phone: account, Esci, CloudFolderRow, CloudSpace); CloudHowFold «Come
                         funziona», closed until tapped (CloudHowPoints); CloudSyncSummary «Sincronizza
                         da solo»: Settings › Cloud «Quando» in one line (syncSummary.ts, pure, tested)
                         and «Modifica» to that page; CloudGames the two views «Questo dispositivo» /
                         «Su cloud» (cloudGames.ts: the ones needing an action first, console chips and
                         search, joined with the library, pure, tested; CloudGameRow;
                         useGameFileActions: Carica / Scarica / Rimuovi, shared with the details, the
                         games acting and a toast at every end), closing the page; cloudState.ts the app's copy of `CloudStatus`, the transfer running, the
                         games list (ONE read of Drive shared by every screen: `ensureGames` reads it when
                         none or older than 5 min, `loadGames` «Aggiorna», a running read joined, an
                         action's answer applied as its row, `forgetGames` on another account or folder),
                         the G04 queue and G05's question, started by useCloudEvents in App.vue;
                         CloudFlowOverlays G04 / G05 (G05 with «Aspetta», and the «saves not uploaded»
                         question, #195), CloudSyncSign G14 (the saves going up as a small
                         sign in the top bar, never over the app; on the phone a tap opens
                         CloudSyncSheet, the saves' status card in a sheet, #212), CloudPushBars (#195: a closed game's
                         push at the bottom of the shell once it lasts 2 s, «Salvataggi su Drive», or its
                         failure with «Riprova»; pushBar.ts, pure, tested), CloudPull G03 in the starting
                         scene («Controllo…» until the pull tells its total, #197), CloudLaunchWait there too (#195: waiting for another device to close the
                         game or finish its push, the check again every 3 s; launchWait.ts, pure, tested),
                         `clearToLaunch` before a library game opens; `userAction` the user's own Drive
                         actions: their button turns (Button `loading`), every attempt says how it ended;
                         cloud.ts the pure decisions, tested),
                         search (X01 / X02, #32: SearchPalette, on the phone the whole screen clear
                         of the bars and the camera with «back» before the field (#214,
                         `DialogSize.Palette`), mounted once in App.vue, opens over its
                         host (useSearch.ts: the shell or the quick menu, Ctrl + K or Y); searchContext.ts
                         what can be chosen there, search.ts the matching, both pure, tested;
                         useSearchSources the actions, settings and games; the quick menu's side is
                         quick-menu/useMenuSearch.ts),
                         notifications (X03, #386 mockup A: NotificationBell in the top bar, its panel on
                         the desktop and TV (a second press closes it, #212); on the phone
                         NotificationsPage in the sections' room instead (#212, AppShell's `notices`: any
                         move closes it); both NoticeList: filters Tutte / Da fare / Non lette, «Da fare»
                         (open matters and the update) on top, then Oggi / Ieri / Prima, NoticeRow (the
                         game's cover with the type's icon, or the type's tile; unread on a lighter ground
                         with a dot; the cover's colours smeared behind, `notice-smear`; its action in the
                         row; × removes it, a swipe left on the phone, swipe.ts), «Elimina le lette»;
                         useNoticeRows the actions (Riprova `retryPush`, Scegli G04, Aggiorna the update
                         offered, Mostra / Leggi / the settings through the shell's jump);
                         notifications.ts the words, icons, sections and filters, pure, tested;
                         NoticeBanners: one arriving while the app runs shows as a banner (computer top
                         right, phone at the top, 6 s with a bar, the pointer stops it, at most 2 + «+N»;
                         in game one line, no actions, 3 s; none over a game in streamer mode; banners.ts
                         pure, tested), in AppShell and, in game, in App.vue), about (`about.lic`'s licences page, a functional
                         placeholder; NewsPage `about.news`, «Novità», #209: every version's notes, the
                         installed one marked, news.ts pure, tested), updates (X06, the update card in the shell on the desktop and TV,
                         UpdateReadyDialog the popup on the phone; the bell keeps one update notice,
                         the latest version's, with «Aggiorna l’app» on the phone's page); the shared status in
                         composables/useUpdates.ts, the offer and its press in useUpdateOffer.ts);
                         design-system/ (the whole design system, its map in design-system/README.md:
                         index.css the entry, tokens/ one file per family, styles/utilities.css the named
                         looks, components/ the primitives, lib/ cn / themeKeys / colour / accent /
                         useDensity, brand/ EmuDome's mark, kit/ the Kit page, development only; it
                         imports nothing of the app but nav.ts and generated/, kit/ excepted),
                         composables/ and lib/ (shared by 2+ features: lib/theme.ts data-theme on <html>,
                         lib/settingsModel.ts),
                         i18n/ (index.ts vue-i18n setup and locale choice, en.json, it.json, labels.ts codes → text);
                         the startup splash (#101) is plain HTML/CSS in
                         app/index.html (the mark on graphite from the first paint, the bar after 2 s;
                         its few values mirror the tokens), faded out by lib/splash.ts once App.vue has
                         decided and rendered the first run or the shell; the window's own background is
                         graphite (emudome-platform desktop.rs), Android 12+ shows the system splash
                         (gen/android res/values-v31)
```
