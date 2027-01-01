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
                         then let go as long, so a press asked while paused reaches it; `LidState` in
                         `Shared`: the shell's lid for the emulation thread to record beside a state
                         (`SlotMeta.lid_closed`, NDS only; a load sends `Event::StateLid` and the shell
                         flips the lid when `flip_needed`); tested),
                         memory_map.rs (#412: `SET_MEMORY_MAPS` copied, each descriptor and its name, never
                         the core's array, into `Shared::memory_map` as `MemoryRegion`s, the core's
                         addresses valid while it is loaded; nothing reads them yet; tested),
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
                         settings/ (settings engine: schema.rs types, catalog.rs the 185 entries,
                         mod.rs levels / resolve / session, store.rs files (a synced file read again
                         with other values than the store had, a Drive pull or a hand edit, records the
                         keys that changed: `take_outside_changes`),
                         keys.rs the keys the Rust code reads, typed and checked against the catalogue when
                         compiled, and `Reader` (a value or the catalogue's default),
                         core_values.rs settings → core options, one table per core in core_values/<core>.rs;
                         presets.rs (`presets.preset`: the four presets as typed bundles written at the Global
                         level in one `set_many`, only keys the Global level accepts and something reads (the
                         3DS' `video.res3d` / `video.texf` / `perf.jit` are in the bundles, `perf.shcache`, Console
                         only, is not; none holds `video.scale`: a preset never changes the image size); `plan` lists the values that really change,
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
                         is EmuDome's own combo, `docs/combo-tasti.md`), the button that opens its
                         microphone (`mic_button`: melonDS DS's L3, pressed by the shell while «Microfono»
                         is held, #419; none for Azahar, whose static noise needs none), how long its frame counter may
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
                         `compose_native` / `render` (`screens/native.rs`, #297): the same layout at the
                         console's own scale, blitted on the CPU, for screenshots;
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
                         tilt.rs (sensor sources that are no sensor, #273: `stick_motion` and `MouseTilt` read the
                         right stick / the mouse as the tilt of the device, an accelerometer with gravity in
                         libretro's m/s², `push_motion` writes a `Motion` into `InputState`; pure, tested; not yet
                         wired to a session, #275)
                         touch.rs (the touch controls, #29: `ControlId` and the controls each console
                         has (`ControlId::of`; ZL / ZR and the C-stick the 3DS's only, last, so a layout
                         saved before them still fits: a control a layout leaves out is not shown),
                         the stick a control moves (`ControlId::stick`), `Layout` / `Layouts` the user's layout per orientation as
                         `touch.tedit` stores it (per device, per console), what a valid one is (each
                         control once, the menu kept, size / opacity limits, hold / turbo on buttons
                         only), `Setup` what the interface reads; the defaults and the geometry are the
                         interface's; pure, unit-tested)
                         save_path.rs (#94: does a core's deepest file fit under the game's folder within
                         the platform's `PathLimits`; checked before the core loads; pure, unit-tested)
                         contract.rs (the Rust ↔ TypeScript contract: ts-rs types and fixtures generated
                         into app/src/generated/, the staleness check; see CLAUDE.md «The Rust ↔ TypeScript contract»)
                         speed_audio.rs (audio off 1×: `audio.ff` mute / resample / WSOLA time-stretch; pure)
                         stick_pointer.rs (the right stick as the stylus, #286: `Cursor` moves over the touch screen in fractions
                         of its drawn rectangle at `FULL_SPEED` × the push past `pad.dead` (`deflection`, a round dead zone rescaled
                         to 0 at its edge), `press_pos` (R3, or R2 when `pad.mod` is r3), `available` (the DS only: the 3DS's right
                         stick is the C-stick); pure, tested through `screens::pointer_at`)
                         library/ (game library: identity.rs console, `<console>:<hex>` id from the content
                         (of a file, an open document or a buffer in memory: `identify_bytes`, the patched
                         ROM's, `patch::patched`), title and NDS/3DS icon; scan.rs folder walk with a path+size+mtime hash cache,
                         the ROM files it skipped counted by reason (`Skipped`: encrypted 3DS,
                         unrecognised, unavailable; on `library://scan` done, said by L11 only after a folder the user
                         picked, `lib/library.ts`); a document the provider does not open within
                         `OPEN_DEADLINE` (a cloud provider still fetching it, #420) is `unavailable`: not read,
                         its game and cache entry kept as they were, and after `TIMEOUTS_PER_TREE` of them the
                         rest of that tree's documents that need opening are not tried; a folder listing
                         the provider is still loading (`WouldBlock`, Android's `EXTRA_LOADING`, #421) is
                         asked again after pauses of 1, 2, 4 s (`list_when_ready`, `Documents::wait`) taken from one
                         `LOADING_BUDGET` (7 s) per tree for the whole scan; once spent, its tree is `not_ready`:
                         not unreachable, its games not found and their cache
                         entries kept as they were, its later loading listings not waited for; progress is sent
                         before each document is opened, each naming the library folder it is in («Nella cartella …»);
                         `location_rank` makes the same game found in
                         several places keep the device's own storage over a cloud provider's;
                         a game belongs to the deepest chosen folder that holds it (#468: a chosen
                         folder inside another is walked as its own, `holds`; removing a folder,
                         `unlist_folder`, moves its games to the deepest remaining one that holds
                         them, the rest unlisted; picked trees hold only their own documents);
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
                         and 3DS product code without the region letter; GB and GBC together by
                         the title and licensee `identity::gb_code` reads from the header, the
                         destination flag as region, #301; never homebrew, hidden games or games
                         the user separated, #192), the version shown: the user's pin, else the
                         one launched last, else the GBC one, then the one added first (#102);
                         the rows in a fixed order: Europe, USA, Japan, the other regions, none,
                         then GBC, then added first (`region_rank`, #192); pure, unit-tested)
                         first_run.rs (first run: whether to show it, its marker; pure, unit-tested; the
                         steps are the interface's, `components/first-run/steps.ts`)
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
                         versions of a game's saves, played on another device, games found, sync done, update ready,
                         news, a part not working `ProblemPart`), an open matter (`Matter`: one per
                         matter kept, settled by `resolve` / `settle` once it is over), `remove` /
                         `clear_read` / `clear_all` (an update notice removed keeps its version from being
                         offered again, `dismissedUpdate`), `report_problem` (a part reported and not
                         recovered since is not recorded again, `reportedProblems`, a part a newer build
                         knows kept as it is), an unread «controller
                         connected» or «sync done» replaced by a newer one; the lines of the Cloud's
                         «Attività» (`Notice::is_log`: saves and settings moved, `SyncFailed` with its
                         `SyncProblem`): born read, not the bell's, its removals leave them, 50 kept apart,
                         the same game's (or the settings') within an hour made one, a failure told once
                         per outage (`report_sync_failure` / `sync_worked`, `reportedSync`); `Notifications` newest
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
                         saves folder (not synced, not in a core's path budget); listing, plain-name check;
                         #297: a two-screen console's screenshot is AS SHOWN, `picture(frame, AsShown)`: the
                         layout on screen (+ the window's proportions, from the shell's `screens::as_shown`)
                         composed by `screens::compose_native` at the console's pixel scale and blitted by
                         `screens::render` (CPU, nearest, turned as the shader turns, black ground) on the I/O
                         worker; the default layout is the core's frame byte for byte; the cover reads the file)
                         cheats.rs (each game's cheats, L08 / #287: `cheats.json` in its saves folder,
                         `{ "$schema": 1, "cheats": [{ "name", "code", "enabled", "format" }] }`
                         (`format` = `CheatFormat`, absent reads as `auto`; `formats` what each console
                         offers, `check` the malformed lines of a code for its format, pure;
                         `malformed_line` what `cheats_set` refuses, only for a cheat that names one:
                         the cores get no format, `retro_cheat_set` takes the code alone), synced with the
                         saves (not a quick save for `cloud.squick`); `read` / `write` (atomic) are the
                         shell's, off the emulation thread, `restore` is what a game starts with; an
                         unreadable file is never written over; `core_code` the form the cores take (lines
                         joined by `+`), `enabled_codes` what `Command::SetCheats` carries, `parse_cht`
                         RetroArch's `.cht` (user import only, no database ships), `supported` (mGBA and
                         melonDS DS through `retro_cheat_reset` / `retro_cheat_set`, `LoadedCore::set_cheats`;
                         the 3DS has none: Azahar does not implement them); unit-tested; melonDS runs the
                         codes only when the ARM7 takes the VBlank interrupt, as an Action Replay does:
                         `tests/nds_cheats_rom.rs` moves a box of the DS test ROM with two type-0 codes, #413)
                         patch/ (ROM patches, L09 / #289; the backend only, nothing calls it yet: opening a
                         game applies no patch and the patch screen is not built. mod.rs `apply` /
                         `apply_all` (IPS, UPS, BPS on byte slices, in-house, no crate; hand-checked reads,
                         a bad or hostile patch is a `PatchError`, never a panic; UPS and BPS check the CRC-32
                         of the source, the target and the patch, a patch for another ROM is refused; IPS has
                         no checksum; result at most `MAX_OUTPUT` = 512 MiB, the largest DS cartridge),
                         `inspect` (format and the ROM a UPS / BPS was made for), `supported` (not the 3DS:
                         Azahar takes a path and 3DS mods are LayeredFS); ips.rs / ups.rs / bps.rs,
                         crc32.rs (table made at compile time), reader.rs (bounds-checked cursor, varints,
                         the footer); store.rs the files, in the ORIGINAL game's saves folder (synced with it):
                         `patches.json` `{ "$schema": 1, "patches": [{ "file", "name", "format" }] }`, in
                         the order applied, and each patch as given in `patches/<sha1>.<ips|ups|bps>`
                         (`add` / `remove` / `reorder` / `load`; a list that cannot be read is never written
                         over, the patch file is written before the list and removed after it; a file name
                         in the list that is not `<40 hex>.<ext>` makes the list unreadable), and the link
                         in the PATCHED game's own folder, `patched-from.json`
                         `{ "$schema": 1, "original": "<console>:<hex>" }` (`write_link` / `read_link`); game.rs
                         `patched`: the patches applied in order to the original's bytes, the patched game's
                         identity from the patched content (`identify_bytes`, so its saves are its own, never
                         the original's) and the original's key; the list is a per-game file like the cheats,
                         not the `content.patches` setting; unit-tested)
                         quick_slot.rs (each game's quick slot, #110: `quick-slot.json` in its saves folder,
                         `{ "$schema": 1, "slot": n }`, synced with the saves (not a quick save for
                         `cloud.squick`); read when the game opens (`restore`: none or unreadable = slot 1,
                         an unreadable file left as it is), written by the session's I/O worker at every
                         move (`Command::SetQuickSlot`); clamped to 1–10 (`LAST`, the largest
                         `saves.slots`: «Rendi rapido» reaches slot 10, the shortcuts cycle 1–9);
                         unit-tested)
                         pad_mapping.rs (the guided setup of a controller SDL has no mapping for, #304; SDL3 only:
                         `Capture`, the pure state machine over `RawSample`s (buttons, hats, axes as the joystick
                         layer numbers them): the 14 `TARGETS` (`bindings::Pos`: face buttons by position, L1, R1,
                         L2, R2, Back, Start, the d-pad) asked one at a time, the first input that was not held
                         before taken, one held across samples one press, an input already another target's
                         refused (`rejected`), `skip` / `back`, an axis read against where it rested (`a2` from a
                         minimum, `a2~` from a maximum, `+a2` / `-a2` from the middle), `line` the SDL mapping
                         `guid,name,a:b0,...,platform:Windows`; store.rs the saved mappings, one entry per model
                         (GUID) in `<app local data>/local-settings/pad-mappings.json`
                         `{ "$schema": 1, "mappings": [{ guid, name, line }] }`, never synced, atomic writes, a
                         file that does not read is never written over (`padMappingsReadFailed`, nothing applied);
                         mapper.rs `Mapper`, what the controller thread drives over the `RawPads` trait (the
                         platform's `PadSource` in the app, a fake in the tests): `apply_saved` at start,
                         `start` / `tick` / `step` / `cancel` / `save` (the system first, then the file: a line SDL
                         refuses is never kept) / `delete` (the system gets the remaining lines only), the pads
                         with no mapping, and the `Notice`s sent as `pads://mapping-*` events; unit-tested with a
                         fake pad source)
                         cover.rs (#85: a cover from the user's image or a screenshot: PNG / JPEG / WebP at
                         most 16 MiB and 8192 px a side, EXIF orientation applied, the 4:5 `CoverView` the
                         interface chose, the spare space the image blurred and dimmed, 720 × 900, JPEG 90,
                         no metadata; covers written before at 600 × 900 stay as they are on disk, shown
                         centre-cropped to 4:5; pure, unit-tested)
                         data_move.rs (the one-time copy of the old identifier's data folders to the new
                         ones, #90: copy + fsync + size/MD5 check per file, the old folders only read, a stamp
                         per new folder until `migration-90/done`, a new folder with data of its own never
                         written over, `migration-90/report.json`; unit-tested)
                         saves_move.rs (the saves' folder of this device, «Cartella dei salvataggi»,
                         `saves.savedir`, #511: `<app local data>/saves-location.json` (none: EmuDome's
                         own `<app data>/saves`), per device, never synced; `locate` at start (an
                         unreadable file: `savesLocationUnreadable`, never written over; a chosen folder
                         not there: `savesFolderMissing`; `Located::ready` says whether the saves can be
                         used now, looked at each time); a chosen folder carries `.emudome-saves`
                         (`MARKER`), its id recorded in the location file: the folder at that path
                         without it (an empty mount point, another disk) is not ready; only EmuDome's
                         items move (`owned`: each game's folder `<console>/<hex of a key>`, its
                         screenshots `screenshots/<console>/<hex>`, `cores.json`, the old layout's backup
                         files in `backups/`), anything else, a ROM in `gba/` or the user's own `backups/`
                         files too, is never moved nor removed, counted as `others`; the
                         move: `check` refuses
                         before any write (from a chosen folder not there, same folder, inside it or
                         holding it, a folder holding EmuDome saves that are not these (a stamp counts only
                         with its journal), a 3DS game's files too long under it, no room), the journal
                         `saves-move.json` first, on the way back what an earlier move left in EmuDome's
                         folder set aside whole as `saves-leftover-<ms>` beside it, the folder chosen
                         stamped, each file copied with its modification time, fsync'd and checked by
                         size + MD5 (data_move's `fingerprint`; a copy a resumed move keeps gets its time
                         and an fsync too, a read-only one it writes over is made writable first), the new
                         folders fsync'd, links not followed, then the location
                         written (the one moment the saves move) and the stamp removed at once, then
                         `finish` removes only the old files
                         whose copy has the same size and time, never through two names of one folder, and
                         the old folder's marker; an
                         interrupted move leaves the old folder in use and goes on when the same folder
                         is chosen again; a start keeps the journal while it cannot finish; `relocate`
                         points the saves at a folder that holds EmuDome saves, in any state, nothing
                         copied or removed (the disk chosen before, after a while on EmuDome's own
                         folder; a folder a move refused as holding saves of its own), refuses one with
                         none (`savesRelocateNoSaves`) and a move's unfinished copy
                         (`savesRelocateUnfinished`), the sync told to forget every game's base first (a
                         callback, its failure refuses), an unreadable location file copied aside first and
                         then written over; unit-tested)
                         bios/ (the user's own BIOS / firmware, `bios.*`: mod.rs slots, check by size + MD5
                         / firmware header / DSi footer (identification only, never a source), assess,
                         status, plan; one table per core in bios/<core>.rs with its policy (melonDS DS:
                         native system files, DSi mode, DS-menu boot); files.rs probe and the copy into
                         the core's system folder via write_atomic; pure, unit-tested)
crates/emudome-platform  EVERYTHING that depends on the operating system or the form factor, one module per OS
                         (desktop.rs shared by the desktops): the main window (create_window), the file
                         pickers (pick_file, pick_any_file, pick_folder: a path, none on Android), the image picker (pick_image: read at most a limit, on every
                         system), logs, core paths, the external surface, the old identifier's
                         data folders (old_data_dirs: beside the new ones on desktop, none on Android),
                         paths.rs (how long a path this process can create: `path_limits`, Windows long
                         paths for the process and the `LongPathsEnabled` policy, read only);
                         storage.rs (`disk_space`: the room on a path's volume, fs2, every system; E13; `volume_missing`: a library folder's disk or card not there),
                         `open_folder` / `OPEN_FOLDER` (a folder in the system's file manager: Explorer,
                         xdg-open; none on Android), `CONTENT_LINKS_DIR`,
                         `move_to_background` (Android's back at the shell's root: `SystemBridge.moveToBack`;
                         false on the desktop), `set_immersive` (Android's system bars hidden while
                         a game is open, `SystemBridge.setImmersive`; nothing on the desktop),
                         `set_light_bars` (their icons for the interface's ground, light or dark,
                         `SystemBridge.setLightBars`; nothing on the desktop),
                         `set_orientation` (`video.orient`: the screen locked while a game is open,
                         `SystemBridge.setRequestedOrientation`; nothing on the desktop);
                         android/ is the Gradle library (Kotlin NativeSurface: SurfaceView under the WebView,
                         whose own haptics it turns off; SystemBridge: the back button, the launch intent's game
                         and the games of later intents (`onNewIntent`, `emu://open-game`), `content://` documents,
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
                         pads/ (the controllers, #47: `PadSource` (open / poll / read / rumble / sensors / set_sensors / read_motion), `PadEvent`,
                         `PadReading` (buttons by position, six axes in SDL's ranges), `PadDevice::rumble` (the pad
                         has a motor); sdl.rs SDL3 on the desktop (`SDL_RumbleGamepad`); android.rs the JNI side of
                         GamepadInput.kt, and its `rumble` (#262: `GamepadInput.rumble` from the controller thread, the
                         pad's own vibrators only, `PadDevice::rumble` true when the device reports one, never the
                         phone's vibrator); android_map.rs Android's key
                         codes and axes as positions, the right stick / triggers layout from the motion
                         ranges, the pads' state, and the vibration's maths (`motor_amplitudes`: strengths
                         0..=65535 to amplitudes 1..=255 for the two vibrators, the stronger of the two for a pad with
                         one, on / off from a quarter of full without amplitude control; `rumble_duration`): pure,
                         tested on every system); motion.rs (#273: `PadSensors`, `PadMotion` in libretro's axes,
                         `from_sdl`; the SDL3 gamepad sensors read in sdl.rs, none on Android); the guided setup's
                         part (#304, `PadSource::MAPPING`: sdl.rs only, android.rs says false and answers nothing):
                         `PadEvent::Unmapped(RawPad)` / `UnmappedGone` from SDL's joystick events for a controller
                         with no gamepad mapping, `raw_open` / `raw_read` (`RawSample`: `SDL_GetJoystickButton` /
                         `Hat` / `Axis`) / `raw_close`, `add_mapping` (`SDL_AddGamepadMapping`: SDL itself then
                         sends the gamepad-added event of a pad the line matches) and `reset_mappings`
                         (`SDL_ReloadGamepadMappings` and the given lines again: SDL has no call to remove one),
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
                         by the `emudome-log` thread, never by the thread that logs; a file of 8 MiB rolls over to
                         `emudome.log.1` and a fresh one starts, identical consecutive lines are
                         written once then `... (repeated N times)`; `about.log` exports both, older first),
                         `pick_save_target` / `write_save_document` (the save dialog; `export.rs`: its types and the pure staging in the cache), `package_text` (a text of the Android APK's assets, `SystemBridge.assetText`:
                         the licence texts `emudomeLicences` packages from `android/licence-assets.json`; none on the desktop), `shipped_cores` (cores.lock's shipped cores, for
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
                         longer unread; `Activation::Notice` back to the app, kept by push_notices.rs
                         and taken by the interface, `notifications_take_pressed`, at
                         `notifications://pressed` and once its list is loaded), asked by the
                         interface's NoticeBanners when a notice arrives with the window not in
                         front (`notifications_toast`, systemNotice.ts;
                         saves not uploaded keep #195's own); on Android (#390, android/notify.rs →
                         `SyncNotifications.notice` / `keepNotices`, channel `emudome-notices`) the
                         cover, else the screenshot, as a BigPictureStyle picture, amber, the button;
                         the tap and the button open the app with the notice in the intent's extras,
                         back as `Activation::Notice` (`nativeNotice`); a notice no longer unread
                         when its picture is read is not shown; the unread list asked before the
                         activity is attached, at the store's opening too, is told once it is)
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
                         the base in the same write; `forget_games` forgets every game's entries in one
                         write, for saves taken from another folder); write_atomic, unreadable never
                         written over;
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
                         activity.rs (what a run tells for the Cloud's «Attività»: `Activity`, the files a
                         game's saves or the settings moved, a failure as its `SyncProblem`
                         (`problem_of`), a run that went through; handed to the app's closure,
                         `CloudService::with_activity`: a pull, a push, a sync; a push after exit that
                         failed has its own «saves not uploaded» notice instead),
                         decide.rs (the
                         conflict rule: none / push / pull / conflict, pure, tested exhaustively),
                         retry.rs (when what could not go is tried again: `Schedule`, `wait_after`: a
                         backoff, the room asked for, a sign-in; pure, tested),
                         marker.rs («in use on <device>»: appProperties of the game's Drive folder,
                         three phases, #195: open (heartbeat 2 min, stale after 10: free), closing
                         (written once the game's thread ended, before its push, with the push's
                         bytes, refreshed while it runs, at least every 30 s; removed when the push
                         went through; silent for 2 min: not uploaded) and not uploaded (the push
                         failed or the settings left it for later; never stale, cleared by a push
                         or a sync of that game, pending or not; the device is its id, never its
                         name: data cleared = a new id, the old id's marker another device's,
                         #407); the phase in keys of its own tied to the beat, so
                         an older build sees the four `inUse*` keys as before; only this device's
                         marker or none is ever turned to a phase after the close; `in_use` pure,
                         tested), sync.rs (`Area` (a game's saves folder ↔
                         its folder found by layout.rs, settings ↔ `EmuDome/settings/`; `EmuDome/` is
                         the folder root.rs finds, whatever its name and place; the index keeps
                         logical paths `<console>/<hex>/<file>`), `Syncer`: plan,
                         pull before launch, push after exit, conflicts resolved keeping the other side
                         under `conflicts/<when>-<device>/` (or both sides, «Tieni entrambe»; the other side's
                         copy always comes to this device, whatever the file, where `emudome_core::saves` lists it with the game's
                         backups and restores it (a row says what it puts back, `Backup::slots`; a quick save
                         comes back with the copy's thumbnail and record or none; a copy that cannot be read
                         whole is not restored), never rotating it away: with `saves.backups` = 0 the save a restore replaces
                         is kept as one more copy; an answer given again after a failure writes no second copy, here or on Drive, and of
                         the copies Drive also holds, marked by a `<file>.on-drive` note, the newest 10 per file stay
                         here), `cloud.squick`'s quick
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
                         the app runs it, no Tauri (a settings file changed on two devices asks nothing: merged key by
                         key, `settings::merge_files`, against the copy of the file as last synced, kept in
                         `sync/base/`; a key changed on both sides takes Drive's value, as does every key Drive
                         has when there is no such copy; this device's file is kept under `conflicts/` when a
                         value of its own is replaced, the newest 5 such copies per file staying; a push that left a file unsent, a side changed since its
                         plan, keeps the game pending and is told `cloudSendIncomplete`; G04's answer leaves a game that
                         is opening or open and then says it did not apply, `saveGameOpen`): `pull_game` / `skip_pull` (G03's «Gioca senza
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
                         what waits is retried: `retry_waiting` / `keep_retrying` (every `RETRY_TICK`, when
                         retry.rs says so: Drive asked first, then the pending pushes, never the open
                         game's nor one the settings hold back, then the owed sync, `owed` in state.json,
                         `owe_sync`; a push told failed is told done; `RetryContext` is what it asks the app,
                         `hold` among it: what a quit waits for while a retried push goes up; a game failing
                         by itself, an unreadable file or a refused request, waits alone, `retry::Stuck`, up
                         to 2 h, and holds back neither the others nor the owed sync),
                         a game opening or open is never synced by a run beside it (`InPlay` is the app's
                         answer, `GameSession::holds`, asked for each game once its area is held;
                         `leave_game`, called before the pull at launch, stops a run already at work on it;
                         the sync it left stays owed; its own exit's push is not asked),
                         `push_running` (the open game's flushed saves, marker and pending kept),
                         `push_after_exit` (the marker «closing» then gone, or «not uploaded» when
                         the push fails or the settings leave it; its start and end on `cloud://push`,
                         `PushEvent`) and `push_again` (the bar's «Riprova»), `skip_next_pull`
                         (the launch wait's «Gioca senza aspettare»),
                         `mark_pending` + `push_game` / `push_pending` (a game stays pending in
                         `<app data>/sync/state.json` until a push goes through, beside the `uploads` (#332: the resumable
                         upload sessions of game files going up, by target `create:<parent>/<name>`: `StateKeeper`, an
                         `UploadKeeper` the content carries as `Resume`; kept before the first chunk, taken back when the upload
                         ends or is stopped, asked on the next one with `bytes */<size>`; `RestDrive::resume_session`; `FakeDrive`
                         keeps sessions too: `interrupt_next_upload_at`, `upload_starts`); a push that sent
                         something (after exit, running, «Riprova», pending, one game's «Sincronizza»)
                         also moves `CloudStatus.last_sync` before the status is told, one that failed
                         or sent nothing does not), `sync_all` / `sync_start`,
                         `games` (one `list_all` + one download per device's library list, a few at a
                         time, never one per game; its rows kept; the other devices' lists told as
                         `Notice::OtherDevices`, also by `read_other_devices` after the sync at start; each list's `updated`
                         kept for `devices`, the «Dispositivi» page's `cloud_devices`,
                         #185) / `game_row` (a row after an action,
                         from those rows, no Drive call, #187) / `upload_game` (quota checked) /
                         `download_game` (room checked first through the injected `FreeSpace`, the
                         file's size + `DOWNLOAD_MARGIN`, `cloudDownloadNoRoom`, #331; temp file, MD5,
                         free name; a sync or a conflict answer whose write finds the disk full says the same code) /
                         `remove_game` (Drive's trash),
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
                         pure), `saves_summary` (the last sync, and how many games wait or are in
                         conflict, counted from `state.json`; read only) and `sync_game` (one game's
                         saves both ways, the sync's X); tests on
                         `FakeDrive`)
app/src-tauri            Tauri shell: lib.rs (wiring only: modules, `AppState`, the per-game hooks, setup, the
                         command list, `blocking()` for heavy commands), game_session.rs (`GameSession`: the
                         open game and what lives as long as it does, open / take / close / abandon; exit-path
                         tests on `FakeCore`), cheats.rs (`cheats_get` / `cheats_check` / `cheats_set` / `cheats_import`:
                         the file read and written off the emulation thread, the open game's session sent
                         `Command::SetCheats` at once), game.rs (opening a game, `close_game`, `abandon_game`),
                         commands.rs (the one-line in-game commands, `key`), protocol.rs (the `emu://` scheme:
                         one route per resource, unknown paths 404), events.rs (every event name),
                         input_display.rs (#242: `input_display_watch(on)`: while on, a thread polls the open game's merged
                         input every 8 ms through `emudome_core::input_display::Gate` and emits `emu://input-display`;
                         a new turn on ends the older thread; a closed game sends nothing; tested),
                         hotkeys.rs (`HotkeyRunner`: the shortcuts of the pads and of the keyboard carried out,
                         one hold shared by both), screens.rs (the open game's `ScreenSession` carried out:
                         the renderer's layout, `emu://screens`, the lid chord pressed on the core (also
                         for a loaded state's recorded lid, `restore_lid`), the
                         `screens_*` commands, `screens_set_phone` (the phone's placement of the open game,
                         empty withdraws it, with the inset it is fitted in: one renderer message) and `screens_phone_start` (where the editor starts it, which
                         replaced `screens_preview`); the webview canvas gets its placements from
                         `screens_placements`), tuning.rs (developer / bench knobs from the environment),
                         window.rs (the app's names for emudome_platform::create_window, and
                         `video.window` / `video.winsize` carried out: the mode at startup and on change,
                         the size only for an open game, `size_target` / `inner_size` pure and tested;
                         «Free»'s size remembered at the first close or quit request of the run (not when
                         maximized, minimized, fullscreen or under the smallest size: `size_to_store`) in
                         `local-settings/window.json`, logical px, taken back at startup fitted to the
                         monitor, `remembered_size`),
                         background_pause.rs (`general.bgpause`: the page's blur / focus through
                         `window_focus`, Android's suspend / resume; pauses and resumes only its own pause:
                         `set_paused` and the pause shortcut make the pause the user's),
                         startup.rs (`startup_game`, and `startup_last_game` for `general.start`; `game_arrived`:
                         a game that reaches the running app, `emu://open-game`),
                         video.rs (wgpu; `GpuService`, one per app, opened on `video.api`'s backend at
                         startup (`GraphicsApi`; none there: wgpu's choice and `graphicsApiUnavailable`;
                         `api_in_use`, the backend its device runs on, answered by `video_graphics_api` for
                         the row's «Automatica (Vulkan)»), owns instance / adapter / device:
                         surfaces attach and detach on it, a 3DS game leases the device
                         (`VulkanLease`) and the device is never remade under it; every submit and present
                         holds its queue lock; `video.api` changed: opened again when a game starts, after
                         the previous one closed and before the new one leases the device
                         (`game::graphics_api_for_next_game`, `api_change` pure; `Renderer::reopen`: the
                         video thread drops its surface and painter, `GpuService::reopen` makes a new
                         instance, the surface is made again from its `SurfaceOrigin`, Tauri's window on the
                         main thread or Android's surface; refused (`Reopened::Busy`) while a game let go
                         still holds a lease, before anything is torn down; a surface the new API cannot use
                         falls back to wgpu's choice with `graphicsApiUnavailable`, as at startup, a main
                         thread too slow does not; a surface not made again is tried again at the next
                         game's start, `Msg::Source`; the open waits for the video thread 30 s at most)), gpu_interop.rs (the one module under wgpu: wgpu-hal / ash,
                         the device opened with what a 3DS core uses (`open_device_for_cores`), the core's
                         image as a texture, raw barriers), hw_render.rs (a Vulkan core's frames: GPU copy
                         of the core's image into a game texture, readback into `Shared::frame`;
                         `headless_setup` for `examples/headless_gpu.rs`),
                         stick_pointer.rs (`pad.pointer` = `right_stick`, #286: `StickPointerOut`, the stylus between polls of the
                         controller thread: the press, the time, what to send; `Poll` / `World` / `Out` keep it testable without Tauri;
                         command `stick_pointer_area`, event `emu://stick-pointer` with a `StickCursor`),
                         audio.rs (cpal), gamepad.rs (the controller thread on emudome_platform::pads,
                         the same on every system; it also carries the game's vibration to the pad last played
                         that has a motor, `pad.rumble` read with the other `pad.*` values, logged as
                         `rumble: first vibration sent to <pad>`; also the guided setup's side (#304): the saved
                         mappings given to SDL right after it opens, the `Mapper` driven each round, the jobs the
                         `pad_mapping_*` commands queue (`pads::Pads::mapping`, run on this thread, 5 s wait,
                         `padMappingUnsupported` on Android, `controllersUnavailable` without the thread), nothing
                         playing or navigating while a setup runs), commands,
                         settings.rs (settings commands, file locations, settings://changed, also for the
                         settings a Drive sync pulled: `outside_changed` after the sync at start and
                         «Sincronizza ora»; `settings_preset_plan` /
                         `settings_preset_apply`: the preset's changes for the confirmation, then written in one go),
                         effects.rs (screen effects: built-in .slangp presets from effects/, fx.* → renderer,
                         emu://effect-error), video.rs runs them through librashader (native path only);
                         effects.rs also sends `video.filter`, `video.vsync` and `a11y.cblind`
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
                         notifications_* commands (`_remove`, `_clear_read`, `_clear_all` too), notifications://changed;
                         `record`, `resolve`, `settle`, `offer_update` and `report_problem` run one at a time, in order, on
                         the `emudome-notices` thread (`Serial`: a record never swaps with its resolve),
                         `record_now` on the caller's (news.rs); the store is managed before the health,
                         which records into it from the start;
                         recorded by cloud.rs (saves not uploaded, two versions; settled when the status
                         no longer lists them; «Attività»'s lines from the service's `Activity`,
                         `sync_failed` / `sync_worked`), library.rs (games a scan EmuDome started added, never the
                         user's own scans, `by_user`; added up in the unread one, its id kept; a game played on a device
                         already known for a minute or more, `played_more`), health.rs (a part not
                         working, settled when it works; not recorded again while an earlier run's report
                         has not recovered; an earlier run's settled 10 s after start, `START_SETTLE`), updates.rs, news.rs; a controller connected is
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
                         to `close_flow::PUSH_GRACE`, 60 s, closing.rs; on Android the push's
                         foreground service holds the process meanwhile, #319),
                         `cloud_game_push` (the bar's «Riprova»), `cloud_skip_next_pull`,
                         `push_running` (`cloud.sbg`, Android going to the background: the open
                         game's saves once its flush is on the disk, its ongoing notification (the
                         foreground service) started at `Suspended` itself, before the flush is waited
                         for, and taken back if the push does not run, #319; and every `cloud.speriod`
                         while it runs, `start_periodic_push`), `start_retrying` (the run's one retry task, started
                         with the service), `startup` (`cloud.sstart`: pending pushes,
                         settings, library list; after a sign-in with no folder remembered it waits for
                         the folder question: `cloud_folders`, `cloud_folder_choose` / `_create` /
                         `_skip`, then the sync at start), `cloud_folder_rename`, `cloud_folder_open`
                         (the folder on the Drive website in the system browser; on Android an
                         `ACTION_VIEW` intent, Drive's app; `opensLinks`; `cloudLinkNotOpened`),
                         `cloud_game_saves` (the game details' Cloud row, no Drive call),
                         `cloud_game_sync` (that game's saves both ways, refused while it is open))
                         push_notices.rs (#195: the pushes' starts, progress and ends, and whether
                         EmuDome is in front, into `emudome_sync::notices` (the decision, pure),
                         its actions to `emudome_platform::notify` with the interface's words
                         (`cloud_notice_texts`, sent by useCloudEvents); «Riprova» pushes again; a push
                         is announced before its first byte and taken back with `cancelled`, a quit that
                         waits asks the platform to hold the process again, `hold_for_pushes`; a refused
                         Android service is logged and the push goes on, pending in `sync/state.json`;
                         a notice's press kept until the interface takes it, #390: a tap that started
                         the app comes before the page listens)
                         updates.rs (#44: `UpdateFlow` carried out on the `emudome-updates` thread,
                         updates_status / _check / _later / _install, `updates://changed`, the
                         `updateReady` notification; installing refused while a game is open; Android
                         through Google Play, #209: Play's refusals as `updatePlayFailed`)
                         about.rs (#44: the licences page's rows from Cargo.toml + cores.lock +
                         THIRD_PARTY.md and their packaged texts: the resources folder, the repo's files in a
                         development build, the APK's assets on Android (`emudome_platform::package_text`, #322);
                         about_export_log through the save dialog)
                         dirs.rs (the data folders: Tauri's, EMUDOME_DATA_DIR, or the old identifier's for a
                         run whose copy did not finish), data_move.rs (that copy, first thing in setup)
                         saves_folder.rs («Cartella dei salvataggi», #511: `locate` at setup gives
                         `AppState::saves` (a `Located` a move or a relocation changes), its problem on
                         the health (`Part::SavesFolder`); `AppState::saves_ready` is what reads and
                         writes the saves ask (game open, saves, cheats, storage deletes, the sync's
                         `SavesRoot` closure): refused while a move runs (`savesMoveRunning`), the location
                         file is unreadable or the chosen folder not there, a chosen folder never made;
                         `saves_location` (with the live `problem`), `saves_pick_folder`, `saves_move`
                         (desktop only; refused while another runs (the flag checked first, taken last so
                         it drops before the sync gate opens), after a game was let go
                         (`savesMoveNeedsRestart`), while a game opens, is open or closing:
                         `AppState::opening` held for the whole move; refused while a Drive run is under
                         way, even between two games of a sync: `CloudService::hold_runs` held for it;
                         progress on `saves://move-progress`; the copy and its checks are
                         `emudome_core::saves_move`'s), `saves_relocate` (the saves looked for in a folder
                         that holds EmuDome saves, nothing copied, refused as `saves_move` says; the sync
                         index forgets every game's base first, `cloud::forget_game_bases`: through the
                         service, or the index file under the lock that makes the service, so a difference
                         with Drive is a conflict, never a push))
                         library.rs (library commands, background scans, library://scan and library://changed,
                         play time (counted only while the core runs: `play_clock.rs`, a pure `Stopwatch`
                         fed by a `Sampler` thread from `Stats::paused`, which every pause source sets
                         through `Command::SetPaused`: the user's, the quick menu, toolbar overlays,
                         `general.bgpause`; every device's total in the rows, each device's share for the
                         details, `apply_other_devices`, #185; banked when the app goes to the background, `flush_play`), covers on emu://cover/<id>, library.watch with notify on desktop, Android's
                         picked document trees walked through `PlatformDocuments` (#47); «Cartelle dei
                         giochi»'s commands (#471): library_open_folder (a chosen folder on disk only),
                         library_remove_folder with `keep` (a picked tree keeps its permission, listed in
                         library/held-trees.json, never written over when it cannot be read),
                         library_restore_folder (only a folder unlinked so this run, back at its place in
                         the list; restorable until the setting is written), library_release_folder (the
                         Snackbar gone), the held trees released at the next start when the app ended
                         first; FolderDto's `title` (a folder's own name) and `picked`; user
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
                         touch_stick (a stick control: the Circle Pad the left stick, the C-stick the
                         right one, `ControlId::stick`), haptic)
                         contract.rs (test only: the shell's DTOs generated into app/src/generated/app/)
app/src                  Vue interface, placed as «Interface structure» says: main.ts, App.vue (the root),
                         emu.ts (typed bridge, its types from generated/), generated/ (written by the Rust
                         contract tests, never by hand), nav.ts (controller/keyboard focus navigation),
                         components/<feature>/ one folder per feature: shell (AppShell: the design system's
                         AppShell and Navigation over the roots Libreria · Notifiche · Impostazioni on the
                         phone, Libreria · Impostazioni on the desktop and in TV (`sections.ts`; «Controller e
                         tastiera» an inner place of Settings, `Place`; Salvataggi and Cloud pages of it,
                         reached by its arrival's `sub`); the red count
                         on Notifiche; the desktop's top bar with the search field (Ctrl K), the Cloud's state
                         (CloudStatus, `cloud.ts` `cloudStateOf`) and the bell, the phone's Library bar the
                         Cloud's state, TV its label beside the controller and no notifications; the
                         Navigation at the bottom on the phone upright, a column on the camera's side on its
                         side (lib/phoneLayout.ts decides, #29); in TV in the head, L / R step it. Back only
                         navigates, `route.ts` `back` (an inner page to its opener or root, a root to the
                         Library, the Library out of the app). An inner page (a SectionPage with `back`)
                         tells the frame (design-system app-shell/innerPage.ts), so the phone's bar becomes
                         its AppBar with no Navigation; a game's details have the «Libreria» pill in the bar.
                         Pages change as pageMotion.ts says (pure, tested: push / pop / fade through on the
                         phone, a fade on the desktop and TV), with the `ed-page-*` utilities of
                         design-system/styles/motion.css; TvButtonBar, TvGlyph), toasts
                         (ToastStack: the design system's SnackbarHost, one at a time, `toasts.ts`
                         `snackbarOf`), tv-mode (TvModeDialog on the design system's Dialog), storage (E13's
                         StorageWarning, phone only; StoragePage «Gestisci lo spazio», its
                         SpaceCard, StorageGameRow, QuickSavesChooser, ScreenshotsGallery,
                         StorageConfirm; storage.ts the pure decisions, tested), library,
                         details (#120, #493: the hero with no «…», then the pill tabs Salvataggi · Trucchi ·
                         Impostazioni · File, tabs.ts, opening on Salvataggi; «Salvataggi» DetailsSaves: GameCloudRow
                         (cloudSavesRow.ts, useGameCloudSaves), the quick saves as SlotList's game list of
                         SaveSlot rows (newest first, gameSaves.ts `newestQuick`), the in-game save, «Importa un
                         salvataggio…» to V05, the backups always open; «Trucchi» CheatsPanel (#287), shared with
                         the quick menu's page: the tab adds, edits and deletes codes (a Dialog; «Annulla» on the
                         delete's Snackbar), the quick menu's page only switches them, saves queued, cheatList.ts
                         pure; «Impostazioni» DetailsSettings: the game's own settings (useGameOverrides, each row
                         opening its page at the game's level, `settingsFor(route, game, key)`), then the
                         controls block (remap, touch controls on the phone); «File» DetailsFiles: name, cover,
                         hide, the grouping action, the file's facts, GameDriveFile; the tab row sticky, in TV
                         a compact head above it once the hero has scrolled away, a change of tab keeps the
                         page, `keptScroll`), saves (the pages of Settings › Salvataggi: SavesSettingsPage,
                         AllSavesPage (every game with saves, a row opening its details) and ImportSavePage;
                         SettingsSubpage their shared shell; SaveSlot the details' slot row; SettingsView
                         shows them in the page's place, settingsSubpages.ts), settings (with
                         FoldersPage «Cartelle dei giochi», #471: a page of Settings › Libreria opened in its
                         place like «Novità», from its summary row SettingFolders, E01's and «Aggiungi giochi»'s
                         «Gestisci cartelle» through the shell's jump `manageFolders`; FolderList the rows,
                         folders.ts pure, tested; «Scollega» with «Annulla» in useFolderRemoval, the
                         Snackbar's `gone` releasing the folder; the catalogue's section `library/search`
                         drawn there only, and not counted by Libreria's «Solo le modificate»; «Cerca di
                         nuovo i giochi» in composables/useRescan.ts: the scan's own count,
                         `library.lastScan`, said by a toast on the page only, the Library's Snackbar
                         (useScanSnackbar) says it in the library; «Cartella dei salvataggi», #511:
                         SavesFolderRow, the row SettingRow draws for `saves.savedir` (the folder as its sub,
                         locked on the phone), SavesFolderDialog (where the saves are, the confirmation, the
                         move with its Progress; a move refused because the folder holds EmuDome saves offers
                         «Usa questi salvataggi», nothing copied, any other failure goes back to the first
                         step with its reason in the note; when their folder is gone, «Scegli dove
                         sono…» / «Usa la cartella di EmuDome», nothing copied), useSavesFolder (the bridge's
                         `saves.location / pickFolder / move / relocate / onMoveProgress`), savesFolder.ts pure,
                         tested), controls,
                         quick-menu (Ridisegno 2 · 10, package «06 · Menu rapido»: the phone upright a sheet at 66 % with its
                         handle (a drag up grows it, down closes the menu) and «Tira su per vedere tutto»; elsewhere a side panel
                         at the right edge, the game fitted beside it; top: the game's name and «Chiudi il gioco» (the close flow),
                         body that scrolls: the pages (on the phone one row of four cards: Tutti gli slot, Schermi e immagine,
                         Trucchi, Controlli touch; elsewhere rows), the tools in one row (`tools.ts` `menuTools`), the
                         SpeedSlider's eight stops (`speedStops.ts`), with the cue over the base until each level's end is seen;
                         base: the strip of slots on a computer and in TV (`slots.ts` `stripSlots`: Automatico, the quick slot,
                         the free slot, `freeSlot`), Carica · Salva with the slot in their note («Annulla» of a load in Carica's
                         place, X with a controller), «Riprendi il gioco», where the focus starts; the outcomes of what the menu
                         does (a save, a change) shown inside it over the base (`MenuSnackbars.vue`, its own toasts, one per
                         source by `key`; in TV X is their «Annulla»); every page goes back to the level and the control
                         that opened it (`useQuickMenuNavigation.ts`, its trail, `openerMark`); «Tutti gli slot» newest first
                         with one «Slot libero» (`slotsByNewest`, the FLIP of `slot-tile/useSlotFlip.ts`);
                         «Schermi e immagine» writes at the open game's Game level at once (`ScreensGamePage.vue`, `useScopedRows`),
                         each change with a Snackbar whose «Annulla» puts back what it replaced (`screensGame.ts` `undoSteps`); «Trucchi»
                         the game's cheats as switches, saved in order as the details' panel does (`details/useCheatSaves.ts`);
                         «Riavvia» and «Chiudere senza salvare?» confirmed by the basic Dialog over the menu; the keys after
                         Carica and Salva from `hints.ts` `menuHints`; the menu reads its few settings through `useMenuSettings.ts`),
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
                         game (`glass-bar`) with one toggle per overlay panel (key table, input display) and the game's
                         tools, each a Low icon Button whose Tooltip says its name and its key read from
                         `KEYBOARD_SHORTCUTS`, «Altro» holding what is not pinned (the design system's Menu; the
                         right-click options and the panels its Popover; on the left or the right edge «Altro» and
                         the panels open beside the bar, toward the window's centre); the list
                         is `toolbarTools.ts` (its ids are `pad.tbtools`' options, held by a test); a tool calls what
                         its shortcut or the quick menu's entry calls (useToolbarTools: the session's methods, the
                         screens' commands, F2 / F3 / Backspace sent with `emu.key`), «Salvataggi» and «Velocità» hang
                         the quick menu's QuickSlots and MenuSpeed in a popover; `pad.toolbar` always / hover /
                         never (hover: the 6 px strip along its edge or the bar itself brings it up, 2 s after the
                         pointer left it goes, 2 s at the start), `pad.tbedge` top / bottom / left / right (dragged to
                         the nearest edge, `toolbarGeometry.ts`), `pad.tblock`, `pad.tbtools`, all per device and
                         computer only; its right-click menu changes them; a panel, «Altro» or the menu open pauses the
                         game and gives the interface the input like the quick menu (`GameSession.setOverlay`:
                         `set_paused` then `set_menu_open`); never takes the focus: its buttons are out of the tab
                         order and a press on it stops there),
                         game (GameCanvas: webview mode, the game flow,
                         useScreenStatus: the open game's `ScreenStatus` from `emu://screens`,
                         GameHud's «Coperchio chiuso» chip, #394),
                         touch (#29: TouchLayer, the touch controls over the game (App.vue, a touch screen):
                         the layout of the console and orientation (touchLayout.ts: the defaults anchored
                         to the window's edges, the geometry, the 8 px grid, the edges kept clear of the
                         game: the band at the bottom in portrait, the side columns in landscape; DS /
                         3DS: the safe top, the band and the L / menu / R strip between the screens
                         upright, the camera's edge on the side), the two styles «Fumé» / «Contorno»
                         (skins.ts, `touch.tskin`: PadStyle.Smoke / Outline of the design system's
                         TouchControls (PadKey, PadDpad, PadStick); the d-pad one cross, padGeometry.ts),
                         tap / hold / turbo
                         (touchPress.ts), `touch.topac` / `thapt` / `thide` / `tpad`
                         (touchVisibility.ts); TouchEditor C06 over the game (from G10, the phone's
                         «Altro › Modifica la disposizione» and the `touch.tedit` row; the game
                         screens are its elements too, #134: C09's ScreenFrame, placeholders on the
                         `surface` ground with no game, the game itself placed live over one
                         (`placement` + `inset`), each frame the console's screen it names, swapped
                         or not (`asShown`); teleported to the body, over the shell's section bar;
                         the tools a Card at the top (TouchToolbar), the open tool a second Card
                         (TouchToolPanel), folded into a row (TouchEditorFolded); a dragged control
                         snaps to the others' edges and centres with a line along each
                         (snapAlign.ts, TouchSnapGuides; every key fills its box, so `rectOf` is
                         what is drawn); nothing picked at first, «Altro» the layout's tools in
                         fixed places, then the picked element's, then «Ripristina» and «Esci senza
                         salvare» after a separator; editorScreens.ts their geometry, useStartScreens
                         where they start (`screens_phone_start`); useTouchEditor the state (a finger on a screen useScreenGesture),
                         editorHistory.ts undo / redo (a pinch or a handle drag is one step), orientationDrafts.ts one draft per orientation
                         (kept across a turn, both saved by one «Salva», the hint to turn the phone),
                         editorToolbar.ts what fits and what goes into «Altro» and which tools a screen
                         has); E14
                         ControllerLostDialog / useControllerLoss (controllerLoss.ts the rule); all the
                         pure modules tested),
                         screen-editor (C09, Trello #28: ScreenEditor over the game at its real size, from
                         G09 and from the `screens.custom` row; a row with no console it has layouts
                         for asks for one first, settings/LayoutConsoleChooser + layoutEditors.ts, #111,
                         for C06 too; from Settings the `surface` ground, on a computer with the
                         snapping grid drawn while snapping is on (`bg-editor-grid`); the panel
                         EditorPanel a PopoverPanel, folded into EditorFolded, the keys in EditorHints
                         (a Card with a ButtonBar, C06's too, at most five hints: Select folds the panel unsaid); the panel keeps the side it opened on unless the selected screen
                         would be wholly under it, never moved by «Parti da»; useScreenEditor the state,
                         the live preview at the Session level and the steps; screenEditor.ts the
                         geometry, pure, tested; the resize handle of both editors, a touch target outside the
                         picked element's bottom-right corner with the Kit's 12 px `focus-ring` square on the corner
                         (ResizeHandle, one finger or the mouse; resizeHandle.ts the pure placement `handleAt`,
                         moved to the nearest inner corner at the window's edge, and the size `dragSize`, aspect
                         kept, limits clamped, top-left anchored; shared by C09 and C06, which clamp to their own
                         minimum and maximum: `dragCorner` for screens, `resizeFromHandle` for controls)),
                         first-run (FirstRun, once per device: marker `<app local data>/first-run/done`,
                         src-tauri/src/first_run.rs; the splash (Domì waking up over index.html's Domì asleep,
                         the system bars handed to the theme at its end), the presentation (4 scenes, «Salta la
                         presentazione») and the setup: folders, controller, the saves of another emulator
                         (shown while the library has or may still get games: a search running counts) and
                         «Tutto pronto», on the design system's OnboardingLayout; steps.ts the order, scenes
                         and foot, pure, tested; in TV the splash is all of it), cover (L12 CoverPicker, coverChoice.ts, coverOf.ts
                         and «Adatta la copertina» CoverCrop, its geometry coverCrop.ts,
                         pure, tested; CoverCropDialog for the screenshot toast's «Usa come copertina»,
                         useCoverRequest), toasts, closing (the loader while a game closes),
                         cloud (#31, #190, #497: CloudSettingsPage, the page of Settings › Cloud, no tabs:
                         signed out the «Collega Google Drive» card (CloudSignedOut) / in the status card
                         (CloudStatusBanner: from local data only, the space, «Sincronizza ora», the account
                         and «Esci» at its foot, CloudAccount) and the rows that open CloudGamesPage,
                         CloudSyncPage (CloudWhat: what and «Quando», EmuDome's folder), CloudDevicesPage and
                         CloudActivityPage; «Come funziona» (CloudHow) under both. SettingsView shows them in
                         the page's place (settingsSubpages.ts). CloudGames: the games here
                         and on Drive (cloudGames.ts: the ones needing an action first, console chips and
                         search, joined with the library, pure, tested, and `placeCounts`: the games only
                         on Drive, only here and on both, for the three filters of the redesign, no screen
                         shows them yet; `sharedGamesRead.test.ts` holds that the three screens that list
                         games share one read and that only cloudState.ts calls `cloud_games`; CloudGameRow;
                         useGameFileActions: Carica / Scarica / Rimuovi, shared with the details, the
                         games acting and a toast at every end); cloudState.ts the app's copy of `CloudStatus`
                         (with `statusChecked` and `signInState`: «signed out» is believed only after `cloud_status`
                         or «Esci» answered, until then the page shows a loading bar, never the invite), the transfer running, the
                         games list (ONE read of Drive shared by every screen: `ensureGames` reads it when
                         none or older than 5 min, `loadGames` «Aggiorna», a running read joined, an
                         action's answer applied as its row, `forgetGames` on another account or folder;
                         useCloudGames reads again whenever no list, read or failure is left, `needsGamesRead`),
                         the G04 queue and G05's question, started by useCloudEvents in App.vue;
                         CloudFlowOverlays G04 / G05 (G05 with «Aspetta», and the «saves not uploaded»
                         question, #195), the saves going up shown by the shell's Cloud state
                         (`sync`, never over the app), CloudPushBars (#195: a closed game's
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
                         host (useSearch.ts: the shell, Ctrl + K or Y); searchContext.ts
                         which actions can run there (only fullscreen), search.ts the matching, both pure, tested;
                         useSearchSources the actions, settings and games; a chosen setting remembers the query,
                         so Back on its page, asked first by SettingsView on the phone and by the shell's
                         back elsewhere, opens the results again (`reopenResults`), and any other move
                         forgets it (`forgetResults`)),
                         notifications (X03, #386 mockup A: NotificationBell in the desktop's top bar,
                         its `notices` Popover (a second press closes it, #212); on the phone
                         NotificationsPage, the Notifiche root of the bottom bar; none in TV); both
                         NoticeList (Ridisegno 2 · 14): the filter Tutte / Da fare / Non lette (a
                         Segmented with each count), the groups Oggi (the time alone) / Prima (the day
                         and time), NoticeRow (the design system's NoticeItem `ed-item--notice`: the
                         type's icon, unread with a dot and in words, ✓ marks it read and hands the focus
                         to the next row, × removes it, a swipe left on the phone, swipe.ts; its action
                         under the text), the empty states (the illustration with nothing at all, the
                         title alone in an empty filter); NoticeActions the head, the Popover's `acts` on
                         the desktop and the page's action in the phone's bar:
                         ✓✓ «Segna tutte come lette» and «…» with «Elimina le lette» and «Elimina tutte…»
                         (asked first in a basic Dialog; a Dialog opened from inside a Popover marks itself
                         `data-over-popover`, OVER_POPOVER, and keeps the desktop panel open; any other
                         Dialog taking the focus closes it), each saying how it ended with a Snackbar;
                         useNoticeRows the rows (the clock read again at each opening and each change of the
                         list) and the actions (Riprova `retryPush`, Scegli G04, Aggiorna the update
                         offered, Mostra / Leggi / the settings through the shell's jump);
                         notifications.ts the words, icons, sections and filters, pure, tested;
                         NoticeBanners: one arriving while the app runs shows as a banner (computer top
                         right, phone at the top, 6 s with a bar, the pointer stops it, at most 2 + «+N»;
                         in game one line, no actions, 3 s; none over a game in streamer mode; banners.ts
                         pure, tested; a system notification's press taken from Rust and carried out
                         as the row's, taken and dropped in game; NoticeBanners.test.ts), in AppShell and, in
                         game, in App.vue), about (`about.lic`'s licences page, its
                         texts cut in steps the d-pad can read, licences.ts pure, tested; NewsPage `about.news`, «Novità», #209: every version's notes, the
                         installed one marked, news.ts pure, tested), updates (X06, the update card in the shell on the desktop and TV only:
                         the phone updates through Google Play; the bell keeps one update notice,
                         the latest version's, with «Aggiorna l’app» on the phone's page); the shared status in
                         composables/useUpdates.ts, the offer and its press in useUpdateOffer.ts);
                         design-system/ (the Kit's design system v2.1, its map in design-system/README.md:
                         index.css the interface's one Tailwind entry (its @source the whole of app/src),
                         tokens/ the Kit's tokens.json per family (themes on [data-theme], accents
                         on [data-accent]) and density.css (the Kit's --d-* per density), styles/ the named
                         looks (glass, the game's colour with oklch(from …), the haze), the focus ring and
                         the motion, lib/ cn / themeKeys / accent (general.accent → data-accent) / colour /
                         zoomed / surface / texts, kit/ the Kit page #kit (sections found by file name),
                         components/ the components, one folder per Kit card, brand/ EmuDome's mark and
                         Domì's awakening from it (#503: domiWake.ts the designer's springs and timeline,
                         pure, tested; domiWakeMount.ts draws it in the first run's `ed-splash`, and gives
                         its first frame, Domì asleep, as markup for index.html); imports
                         nothing of the app but nav.ts and generated/; the only design system),
                         composables/ and lib/ (shared by 2+ features: lib/theme.ts data-theme on <html> and
                         Android's bar icons for it, lib/systemBars.ts,
                         lib/settingsModel.ts, lib/settingReaders.ts the settings only the interface reads),
                         i18n/ (index.ts vue-i18n setup and locale choice, en.json, it.json, labels.ts codes → text);
                         the startup splash (#101) is plain HTML/CSS in
                         app/index.html (Domì asleep on the splash's ground from the first paint, a copy
                         lib/splash.test.ts keeps equal to `asleep()`; its few values mirror onboarding.css),
                         faded out by lib/splash.ts once App.vue has rendered the first run or the shell (no
                         awakening at a normal start; the first run's splash wakes him from the same place),
                         the system bars then on the theme's ground (`splashGone`, lib/theme.ts); the
                         window's own background is graphite (emudome-platform desktop.rs),
                         Android 12+ shows the system splash with the same frame (gen/android res/values-v31,
                         ic_splash from scripts/app-icons.mjs --splash), kept by MainActivity until the
                         WebView has painted the page (2.5 s at most), its icon raised to the page's place as it
                         leaves
```

## How the parts work together

The cross-cutting flows in full (moved out of `CLAUDE.md`, which keeps one line per flow). Read the flow you touch
before changing it, and keep it current in the same commit.

- The interface never touches the core: it calls the Tauri commands, which send `Command` to the `Session`.
  The core runs on its own thread. The libretro callbacks find their context through the loaded core's slot
  (`callbacks.rs`: 8 static slots, one callback set per slot), so calls from a core's own threads reach it and
  a core let go keeps its slot, empty, forever. The core's logger (`GET_LOG_INTERFACE`) is variadic C, so it is
  C: `crates/emudome-core/csrc/core_log.c` (built by its `build.rs` with `cc`) formats the line with `vsnprintf`
  into a 1 KiB stack buffer (cut with ` [...]`, the trailing newline stripped) and hands it to Rust
  (`emudome_core_log_line`), logged under the target `core` at the core's level (#159). The core's memory map
  (`SET_MEMORY_MAPS`) is accepted and copied into `Shared::memory_map` (`memory_map.rs`, #412). A `need_fullpath` core (Azahar) gets the game's path only: the
  host never reads its file (`GameContent`, `core.rs`); when the core took the VFS interface (`vfs.rs`) and the game
  is an Android document, the core's opens of that path are served from the document's descriptor.
- The open game is one `GameSession` (`app/src-tauri/src/game_session.rs`): the `Session`, `CurrentShared`, the
  key of the game whose files are in use (until its thread ended), and the per-game parts as `Hooks` started in
  order and stopped in reverse (renderer source, settings session, core options that follow the settings, the
  screens, the window's size, play time; a new per-game part is one more hook in `lib.rs`).
- Ending a game: every way out (closing the game, opening another, closing the window, quitting) takes it out
  through `GameSession::take` (the close flow, `closing.rs`) or, for `RunEvent::Exit` only, `GameSession::close`,
  and waits for the thread's exit writes (the close flow asks «Aspetta / Chiudi comunque» after `CLOSE_TIMEOUT`,
  10 s; `GameSession::close` waits while a save write is in progress, below): the `.sav` first, then the state
  the stop's `ExitSave` asks for (`Command::Stop(ExitSave)`, `Session::stop_with`, `Leaving::stop`; `setting`, the default of
  every way out, writes one automatic save into the rotation only with `saves.autoexit` on, off by default;
  `quickSlot` and `skip` are the quick menu's «Chiudere senza salvare?» answers, below; `nothing`, the resume
  question's way out «Torna alla libreria» (B, the ×; `useGameLaunch.answerResume`): EmuDome writes no file, not
  the `.sav` either, whatever `saves.autoexit` says (nothing was played; the core still unloads); and every session
  the app starts is held until its first unpause (`SessionOptions::hold_until_shown`; `Resume::Ask` holds the same
  way on its own): no exit, flush or timer writes an automatic save meanwhile, the `.sav` as always. The core is
  held paused behind G01's dive until `session.begin`, so a window closed during the opening scene writes no
  automatic save of a game nobody saw (and nothing begins, `useGameLaunch.load`); with `general.bgpause` a game
  ready while EmuDome is not in front stays held there until it is back (`components/game/inFront.ts`: Rust's
  background pause sees an already paused game); `begin` lets it go, or keeps it for the resume question (asked only when
  the game started without a choice and has a newest save, automatic or a slot of the user's, which «Riprendi» loads, `components/game/resume.ts`); `closing::close_game` takes
  it and hands it to the close it starts, no other request's). The saves model (#197, `docs/superpowers/specs/
  2026-12-09-saves-model-design.md`): the automatic saves are EmuDome's backup, written every `saves.autoq` in turn
  over `saves.autokeep` files (`AUTO_SLOTS`: `auto.state`, `auto-2.state`… ; `saves::next_auto_slot`, picked by the
  I/O worker), never by a close unless `saves.autoexit` asks (then over the newest member while it is younger than
  `saves.autoq`, `saves::exit_auto_slot`, so closes and Android's trips to the background keep the backups spaced); the slots 1…x are the user's; a game resumes from its
  newest save of all (`saves::newest_slot`, by the time in each save's record `slotN.json` / `auto-k.json`,
  `SlotMeta.saved_at_ms`, else the file's mtime, which a pull sets to Drive's `modifiedTime`: a save pulled from Drive
  is not newer for its download). Each save says what it is (`saves::SlotKind`: automatic, the game's quick slot, another numbered one), in `saves_game`'s `QuickSave.kind` and `GameInfo.newestSaveKind`, so the interface reads no file for it. Every record also names the game it was taken from (`SlotMeta.content_id`, the
  library's content id, #402): every load of a slot (the quick menu's, a hotkey's, the start's) goes through
  `emu_loop::load_slot`, which refuses a record naming another game with `stateOtherGame` before the core sees it
  (the game goes on untouched); a record without it (older) loads as before. A game that is not advancing writes no
  automatic save, periodic or on a close / flush (`emu_loop::Advance`: most of the last 30 measured seconds below a
  quarter of the speed asked for, at least 5 of them, cleared at every load), so a broken state never rotates over the
  good ones; the user's own saves are not held back (a skip goes to the log only: a notice would repeat at every
  automatic save). At `Resume::Newest` a newest save that does not load (another game's, a broken one) is said and
  the next newest is tried (`saves::slots_newest_first`), so the game resumes from the newest good one; the slot the
  user picked (`Resume::Slot`) has no fallback. The start's load is the session's own (`SessionOptions::resume`: `Resume::Newest` for
  `saves.resume` = always, `Resume::Slot` for the slot the library's «Riprendi» / V03 names through `library_open`,
  which then asks nothing, `game::start_load`): one load before the first frame, `StateLoaded { resumed: true }`, so the
  quick menu shows its «Ripreso dallo slot N · Annulla» line (a load the user asked for says «Caricato») only until
  the first menu closes (#257, #411); a game whose loads are refused (`state_load_block`) never gets either line
  (`useGameEvents.ts` drops `stateLoaded` for it). Only
  «Salva e chiudi» writes a numbered slot on a close. Android going to the background
  (`onPause`) sends `Command::Flush` (the same writes; the game keeps running, or pauses with `general.bgpause`
  until `onResume`, `background_pause.rs`); its sender is told once the writes are done, and with Drive sync on the
  game's saves are then pushed in the background (`cloud::push_running`: the marker and the pending entry stay). A thread that does not stop in
  time, or is abandoned after E11, is let go: the session is dead (no file, no event, no `retro_unload_game` /
  `retro_deinit`) and its core is refused with `coreNeedsRestart` until the app restarts. With Drive sync on, the
  session's end-of-thread check (`AfterEnd`) also starts the game's push in the background (`cloud::after_exit`);
  closing the game never waits for it; quitting does, with the window hidden, for at most `close_flow::PUSH_GRACE`
  (60 s; `closing.rs`; on Android the push's foreground service, `SyncService`, holds the process, started while the
  app is in front or at `onPause`, #319; the system may refuse it, then the push goes on without it), and a game let
  go, ended by `RunEvent::Exit`, cut off there or whose process the system ended stays pending for the next start.
- The in-game save (`.sav`) while the game runs (#401, `SramWatch` in `emu_loop.rs`): the emulation thread compares
  the core's save memory with its last copy every 250 ms and writes it once a change has stayed the same for 1 s (a
  game writes its save a block at a time over several frames), at the latest 30 s after the first change (a game
  that never stops writing), and at once when the game pauses (no frame, no check while paused); an unchanged save
  is never written again. So a save is on the disk about 1.5 s after the game stops writing it. A write that fails is
  said (`saveFileFailed`, once until one succeeds) and made again 30 s later. A `.sav` that is there and cannot be
  read refuses the start (`saveReadFailed`), so no blank save is written over it, and it stays as it is. Only one that
  is certainly broken (empty, over 16 MiB, not a file) is moved aside as `broken-<ms>.sav` before the start
  (`saveUnreadable`, `saves::check_in_game`). A cartridge clock the core keeps
  right after the save memory (mGBA, GB MBC3: `RETRO_MEMORY_RTC`) is part of the save, the `.sav`'s footer.
- Writes while the game runs (quick saves, the periodic auto quick save, the `.sav`, «Annulla» of a save,
  screenshots, the game's quick slot) go to the session's I/O worker (`session/io.rs`, thread `emudome-io`): the emulation thread only
  serializes and copies the bytes; the worker reads what the slot held, writes atomically, encodes the PNG and sends
  the event. The emulation thread waits for it before reading a slot (load), before `Flush` and at the end of the
  session, whose exit writes stay synchronous. Rewind serializes into reused buffers and encodes its differences on
  its own thread (`emudome-rewind`); stepping back turns the newest state into the older one in place. In the pause «Torna indietro» (#381, `Command::Scrub`) shows a state N seconds back (`Rewind::peek`, one frame run silent to draw it) and keeps the moment it paused; resuming, a quick save or holding rewind go on from the state shown (`Rewind::go_back` drops the newer ones), any other command (a load, a reset, a flush, the stop) gives the paused moment and its picture back first. The loop sends `Event::Rewinding { on }` (`emu://session`, type `rewinding`) once each time rewind really starts or ends (a repeated or refused request sends nothing); the HUD chip follows it (#296).
- **Video, two paths:**
  - **Native**: wgpu draws on the window, under a transparent child webview ("ui").
    Needs Tauri's `unstable` feature (`window.add_child`). The device is made with the first surface and
    kept: a detach or a new surface replaces the surface only (a new device only if the GPU cannot present
    to the new surface). It presents only when something changed (a new frame wakes it through
    `Shared::frame_wake`, or a message), else sleeps; a minimized window draws nothing; a failed present waits
    8 ms. A detach waits for the GPU to finish before the surface goes (Android destroys it right after). Pacing
    options (present-driven / audio-driven): `docs/video-pacing.md`. `video.vsync` picks the present mode
    (on: `AutoVsync`, off: `AutoNoVsync`), applied at once by configuring the surface again; the
    `EMUDOME_PRESENT_MODE` knob overrides it (`tuning.rs`). The row is disabled on Compatible.
  - **Webview**: the RGBA frames reach a `<canvas>` through the `emu://frame?since=N` protocol.
  - **Which path** (`tuning::startup_video`): `EMUDOME_VIDEO` wins; otherwise the native renderer is made where the
    system can draw under the webview (`emudome_platform::native_video_default`: not Linux/GTK) and `video.path`
    (Global, per device) picks where the game starts. A change from Settings switches live (`useVideoMode.ts`, on
    `settings://changed`, newest change only). Without a renderer (Linux, or its start failed: `nativeVideoFallback`,
    told only when the game was meant to start native) the row is locked, showing Compatibile,
    and the setting is left as the user chose it. Both names map in one place (`lib/videoMode.ts`, `VideoPath::from_option`).
  - **Smoothing** (`video.filter`, `emudome_core::effects::Smoothing`): «none» nearest, «light» sharp bilinear (each
    pixel enlarged by the largest whole scale that fits along the frame's axes, blended only across what is left),
    «soft» bilinear. Native: one linear sampler, the shader picks the sample point per screen (`game_uv`, the
    `Screen` uniform's `smoothing` and `scale`), clamped inside the screen's own part of the frame so two screens
    never bleed into each other; the effect's own output is still sampled nearest. Webview: `screenSmoothing`
    (`screenDraw.ts`), the screen enlarged sharp into a canvas of its own, then drawn smoothed. Live on a change,
    a previewed (Session) value included.
  - **Colour-blind filter** (`a11y.cblind`, `emudome_core::colour_blind`): one 3×3 daltonization matrix per
    option, on the sRGB-encoded colour as the last step, one option at a time. Native: in each screen's
    `Screen` uniform, applied after the smoothing and the screen effect (identity without a filter, no extra
    pass). Webview: an SVG `feColorMatrix` on the canvas (`GameCanvas.vue`), its values from the generated
    `colour-blind.json`. Screenshots and thumbnails keep the game's own colours.
  - **Screens** (Trello #28): both paths draw each screen of the frame where `emudome_core::screens::compose`
    puts it for the open game's layout (`screens.*`, the layout shown, swapped or not, and `video.aspect` and
    `video.scale` for every console: 4:3 / 16:9 stretch the composed picture, «fit» / «integer» / «fill» size it,
    a custom layout excepted): the native renderer one
    draw per screen (`Renderer::set_layout`), the webview canvas from `screens_placements` (it decides no
    geometry: `GameCanvas.vue`, `screenDraw.ts`). Touch maps back through the same layout (`pointer`).
    A press (mouse, finger, pen) that starts on the touch screen is the stylus until let go: dragged off
    the screen it stays pressed at the nearest edge, as the console's frame holds the stylus; one that
    starts elsewhere is never the stylus (`screens::Press`, `Reach`, `InputState::report_pointer`).
    A tap let go before the core's next frame still reads pressed for that frame, at its position: the pointer
    going down sets a latch (`InputState::touched`) that the frame's snapshot (`InputState::frame_snapshot`)
    clears, and `input_poll` keeps that frame's pressed pointer (`CallbackCtx::frame_pointer`); the next
    frame reads it let go.
    On a phone a two-screen game opens on `auto` (`screens.cycle`'s phone default:
    `auto`, `big_small`, `top_only`) and, like a one-screen game (#105), fills its room: `video.scale`'s
    phone default is «fit» (a `default_rules` entry; «integer» on a computer), so a GBA upright is 360 px wide on
    a 360 px phone; the touch controls' inset carries the rest (`Inset::between`, `Align::Apart`
    upright, `Align::Top` on the side), so both renderers and `pointer` get the same placements.
    A phone placement saved in C06 (#134, `touch.tscreens`) replaces the chosen layout while the touch controls are
    in use: `TouchLayer` sends it and withdraws it when the controls are
    hidden (`touch.tpad`; `touch.thide` only fades them); `useGameSession` sends a placement and the inset of the
    same change as one call (`screens_set_phone` with the inset, `Renderer::set_view`), so no frame pairs the new
    placement with the old inset; an inset alone stays `set_video_inset`. It is placed over the whole window, not in what the
    controls leave (they may overlap it); the quick menu's inset fits its screens, taken together, into the room
    left (scaled uniformly, never past their size, centred across, against the phone's sheet upright) and it comes
    back at its place when the menu closes; G09 says «Dalla disposizione touch» on the layout card and on
    «Dimensione dell'immagine» (`video.scale` does not apply to it) and offers no cycle, and L3 + R3
    shows G09's reason as a toast (`emu://hotkey` `layoutHeld`).
  - The default per OS is `NATIVE_VIDEO_DEFAULT` in `emudome-platform`: Linux uses the webview.
  - `Shared::frame` holds its pixels in an `Arc`: the sink converts the core's frame into a back buffer outside the
    lock and swaps it in; readers (texture upload, the webview's copy, PNG thumbnails and screenshots) clone the
    `Arc` under the lock and work after letting go. A buffer no reader holds is converted into again.
- tauri, wgpu and librashader are pinned to exact versions (`=x.y.z`, `app/src-tauri/Cargo.toml`, tauri also in
  `emudome-platform`) and upgrade only together, as one task ending with a native-video smoke test.
- Screen effects (`fx.*`): librashader 0.12 (its wgpu must stay our wgpu version) renders the game texture
  (`Rgba8Unorm`, the core's sRGB bytes as they are: the whole frame, every screen) into a texture of the frame's
  size times the largest screen's scale; our pass cuts each screen out of it like the plain image and mixes it
  over the plain image (`fx.fxint`, `fx.fxbright`). Rows with `needs_native_video` are disabled on Compatible (X05). Rows with `next_game` (`video.api`,
  `speed.spstart`, `saves.resume`: read when a game starts) say «Vale dal prossimo avvio di un gioco.»; every row saves
  at once and shows «Modificato · Ripristina» at the level it was changed.
  GPU check without a window: `cargo test -p emudome --lib gpu_tests -- --ignored` (`EMUDOME_FX_DUMP=<dir>` for PNGs).
- Audio: a lock-free SPSC ring (`emudome_core::audio::AudioRing`, rtrb) from the emulation thread to the cpal
  callback, linear resampling to the device's rate, ±0.5% correction on the ring's fill level towards the queue
  target; the reader drops what is queued beyond the limit, oldest first (`audio.lat`, `audio::Latency`, read by
  every callback from an atomic: Low 30 / 75 ms, Balanced 60 / 150 ms, Safe 120 / 300 ms). The volume (`audio.vol`: the open game's, a previewed (Session) value included, «Tutti i giochi» with none
  open; `audio::volume_changed` at every change and when a game opens or closes) is a gain on a square curve
  (`emudome_core::audio::volume_gain`: 5 % about -52 dB, 80 % -4 dB), read by every callback from an atomic and ramped
  over one callback. The device is
  `audio.out` (the system's default, followed every 2 s, or a device by name: missing, the default plays until it
  is back; the names come from `settings_runtime_options`, asked again every 3 s while the row is shown, on every platform (a failure toasted once), since cpal
  tells nothing when a device comes or goes: `useSettingRow.ts`). A ring that runs dry (a stall: a 3DS quick save takes ~0.25 s, #98;
  a pause; a game's start) fades out and stays silent until it holds the queue target again, then fades back in
  (`Resampler` in `app/src-tauri/src/audio.rs`). Off 1× `audio.ff` decides (`speed_audio.rs`, on the emulation thread,
  before the push): muted, resampled by the speed (pitch moves), or time-stretched (pitch kept); either way about
  real time reaches the ring. At Max the speed is measured. The real-time threads (audio callback, controllers)
  read the open game through `CurrentShared` (an `ArcSwapOption`, no lock); the callback records its measurements
  only in bench mode, with `try_lock`.
- Core options: the settings' values come from `settings::core_values` (a `CoreTable` per core: setting → core
  option, `Live` or `Restart`). A change while the game runs: live options go to the core
  (`GET_VARIABLE_UPDATE`), restart ones are listed in `emu://core-restart` (`core_settings.rs`).
- Keyboard (Trello #81): the webview has the focus, so it receives the keys and forwards them raw to Rust (`key`
  command: `KeyboardEvent.code`, down / up, repeat); Rust routes them (`emudome_core::keyboard::KeyRouter`, the
  keyboard's row of `pad.remap` for the game's buttons) and carries the shortcuts out with the controllers' runner
  (`hotkeys.rs`). What stays in the page (`useGameKeys.ts`, `keyRoute.ts`): Esc (quick menu / back), F8 (the input display), F10 (the key table, G12),
  F11 and the menus' focus keys (`nav.ts`). Opening the quick menu (`set_menu_open`) and the window losing the focus
  (`WindowEvent::Focused(false)`, and the page's `blur` through `window_focus`) let go of every keyboard button and
  end the keyboard's fast forward and held rewind, in Rust. The touch controls send buttons (`input`) on their own
  source (`input::Source::Touch`, so letting go of the keyboard never drops a finger's button), and the 3DS Circle
  Pad and C-stick drawn on screen (`touch_stick` with the control's id) are the left and the right stick while moved
  (`InputState::set_touch_stick`, one atomic per stick, merged into the snapshot).
  Controllers go through one controller thread (`gamepad.rs`, the same on every system) reading
  `emudome_platform::pads::PadSource`: SDL3 on the desktop; on Android (#47) the system's own `KeyEvent` /
  `MotionEvent` of gamepad and joystick devices, taken by `GamepadInput.kt` in a wrapper of the activity window's
  `Window.Callback` before the WebView sees them (touch, the phone's own back key, keyboards and IME go on to the
  system, and so does a pad key EmuDome does not read), raw codes and axis values over JNI, mapped in Rust
  (`pads/android_map.rs`: `KEYCODE_BUTTON_A` the bottom button as SDL reads it, the right stick on `AXIS_Z` /
  `AXIS_RZ` or `AXIS_RX` / `AXIS_RY` and the triggers chosen from the device's motion ranges, a digital L2 / R2 a full
  axis; the kind from the USB vendor id, then the name). A part of the phone that says it is a gamepad or joystick (a fingerprint sensor's `uinput-goodix`, `uinput-fpc`:
  `android_map::is_phone_part`) is never taken for one: logged and left to the system. Logcat: `android pad connected: <name> <vid>:<pid>` and,
  in a debug build, a line per key and per coarse change. RetroArch-style positional mapping; triggers past half travel
  count as L2/R2, and the left stick as the d-pad in the interface and in a game with no left analog
  (`bindings::left_stick_is_dpad`, `has_left_analog`: only the 3DS has one, so its Circle Pad is an analog only).
  SDL opens as gamepads only the controllers its database (or a mapping given to it) knows; any other is a plain
  joystick that never reaches `PadSource::poll` as a pad. On the desktop the guided setup (#304,
  `emudome_core::pad_mapping`, `docs/architecture.md` module map) covers them: SDL's joystick events list the pads with
  no mapping (`PadEvent::Unmapped`, `pads://mapping-unmapped`), `pad_mapping_start` opens one for its raw inputs, the
  user presses the 14 buttons on the controller (`pads://mapping-progress` at each), `pad_mapping_save` gives SDL the
  line and keeps it per model in `local-settings/pad-mappings.json`, and every start gives the saved lines to SDL before
  the pads are read. SDL itself then sends the gamepad-added event, so the pad joins the list like any other. Android
  has no such step (the system's key codes carry the layout): the commands answer `padMappingUnsupported`.
  Both sticks also reach the core as `RETRO_DEVICE_ANALOG` while the game has the
  input (`Routed::game_has_input`); the touch controls' sticks too read centred while the interface has it
  (`InputState::set_interface_has_input`, from the controller thread's poll and `set_menu_open`). The console's
  own buttons only reach the core: `Session::start` gives the `InputState` its console (`set_console`,
  `bindings::unused_buttons`), and `mask()` drops the others (L2 / R2 on a GB, GBC, GBA or DS, L3 / R3 on all)
  from the keyboard's, the controllers' and the touch controls' sources, never from the shell's own (the DS lid's
  L2 + Y chord, and melonDS DS's microphone button L3 while «Microfono» is held: `set_microphone`, its button
  from the console's `CoreProfile::mic_button`, #419); the combos are decided by the router before that. The core reads a frozen `input::Snapshot`, taken before each frame
  (`frame_snapshot`, which also holds a pointer tap shorter than a frame) and at its `input_poll`, never the live
  state mid-frame.
  Sensors (`GET_SENSOR_INTERFACE`, mGBA's tilt / gyro / solar cartridges, Azahar's accelerometer and gyroscope): one
  `set_sensor_state` / `get_sensor_input` per callback slot (`callbacks.rs`), port 0 only. The seven readings
  (accelerometer x/y/z in m/s², gyroscope x/y/z in rad/s, light in lux) are `f32` bits in atomics in `InputState`
  (`set_reading`), frozen into `Snapshot::sensors`, which `get_sensor_input` reads. The core turning a sensor on is
  accepted only when the shell said it can feed it (`set_sensors_available`, from `SessionOptions::sensors` before the
  core runs: `tilt::sensors_for` of `pad.gyro`'s source, none for `off`, then the cores keep their own fallback); the
  sensors turned on are `InputState::sensors_enabled`, for the shell to start and stop their sources.
  `pad.gyro` (#275) picks the one source that feeds them, a pure function (`tilt::choose_source`: the choice and what the
  device offers, `Offers`; a choice the device cannot feed is `off`): `controller` is the first pad with sensors (SDL3 on
  the desktop, `PadSource::MOTION`; its sensors run only while the core has them on), `right_stick` the right stick as a tilt
  (`tilt::stick_motion`), written by `MotionOut` on the controller thread (`gamepad.rs`) through `tilt::push_motion`, the
  acceleration in g for Azahar (`InputState::accel_in_g`). `mouse` (#396, desktop only: the
  row's option is `options_on` Desktop) is `tilt::MouseTilt`: the game view (`useMouseTilt.ts`, while a game is open, the
  quick menu closed and `pad.gyro` is mouse) sends the movement of `pointermove` events of a mouse, summed per animation
  frame, through `touch::motion_mouse` (`emu.touch.mouseMove`) into two atomics of `InputState` (`add_mouse_move`); the pad
  poll takes them (`take_mouse_move`), piles them into the tilt and eases it back to level when the mouse rests
  (`MouseTilt::ease`). `phone` (#274, Android's SensorManager, an Android-only option) has no source yet and reads as `off`, so the row shows it disabled with its reason (`schema::unavailable_options`): the
  device lies flat.
  `pad.pointer` = `right_stick` (#286, the DS only) is the stylus: `StickPointerOut` (`stick_pointer.rs`, polled by `gamepad.rs`
  while the game has the controller) moves a `stick_pointer::Cursor`, kept as fractions of the touch screen's drawn
  rectangle (`screens::touch_rect`, composed in the area the interface reports with `stick_pointer_area`), and touches
  through `screens::pointer_at` held at the edge, the mouse's own path, into `InputState::set_pointer`; the stick's click
  (R3) is the press. On the 3DS (`InputState::stick_pointer_available` false) it does nothing, the C-stick stays the
  game's, and the row shows `right_stick` disabled with its reason there (`EntryDto::unavailable_options`). The ring is
  `StickCursorRing.vue`, placed by the `emu://stick-pointer` shares of the window (`useStickCursor.ts`).
  See also `docs/feasibility-hw-render.md` «Sensors».
- **Controller routing lives in Rust**, as a pure function: `emudome_core::hotkeys::Router::step`
  (previous state, buttons, time → game mask + actions), unit-tested without SDL. Three modes:
  - in game: buttons go to the core, except the modifier L3, which never does;
  - L3 held: combos from the **one table** `DEFAULT_COMBOS` (`hotkeys.rs`, remappable in Phase 1),
    carried out by `HotkeyRunner` in `hotkeys.rs`, shared with the keyboard (session `Command`s, or events for
    the UI; a hold from both, Tab and L3 + R2, ends with the last release; with `speed.ffmode` = toggle Tab
    latches its hold until its next press, the quick menu or the focus loss, `keyboard::KeyRouter`);
    the full table and its TODOs are in `docs/combo-tasti.md` section 5;
  - the interface has the input (quick menu open, or no game): the game gets nothing, d-pad / A / B
    become `emu://nav` steps with key repeat (400 ms, then every 120 ms; a repeat is `Action::NavRepeat`,
    which nav.ts drops where the focus is in a `data-nav-once` part: the sections' bar, a TV row whose
    ◀ ▶ change a value in place; a stick direction goes off only `STICK_RELEASE_MARGIN` under
    `pad.stickdpad`, so a stick near it does not flicker presses); L1 / R1 `prev` / `next` (a scope's
    `tab`: tabs, TV's sections), L2 / R2 `prevLevel` / `nextLevel` (a scope's `level`: the Settings
    scope bar; in game they stay the game's, L3 + L2 / R2 Rewind and the held fast forward), X `more`,
    Select `select`, Start `start` (the focused element answers the `navstart` event nav.ts sends it: its «…», or the
    page its row opens), Y `search` (the shell opens the search everywhere, X01: a scope's `search` handler,
    bubbling like `back`), and the right stick past `pad.stickdpad` (`PadInput::stick`) `stickUp` /
    `stickDown` / `stickLeft` / `stickRight`, repeating like the d-pad (the C09 screens editor's own steps).
  The interface tells Rust the menu is open with the `set_menu_open` command. While it reads the buttons itself
  (a button's capture, the button test: `gamepad_capture`, held through `lib/controls.ts` `readPad`) the pads go to
  `Router::listen` instead: nothing plays or navigates, and Guide / Home alone comes back as `home`, the way out
  (nav.ts `onHomeButton`, the newest listener). Holding the menu's back button 1 s ends both too, for a system
  that takes Home for itself.
- The library's cover grid is windowed (Trello #91, `components/library/useCoverWindow.ts`, sums in
  `coverWindow.ts`): only the rows near the screen plus 2 are in the DOM, the grid's padding stands for the rest
  (rows measured once rendered, the others estimated), and a re-render never moves what is on screen. Inside it
  the controller and the arrows move by row and column (`coverGridNav.ts`, registered with nav.ts's
  `useNavGrid`), and leave it at its edges by the spatial rule; a focused tile scrolled out of the DOM parks the
  focus on the grid (no ring) and gets it back when rendered again. Measured headless with 3005 / 10 005 mock
  games (`scripts/headless/screens/library-scale.mjs`): a d-pad step 64 / 146 ms before, under 1 ms after.
  The phone's list (`GameList.vue`, one column of `GameRow`s, two on its side: #105) is the same windowing, its
  steps `listStep` (by row in the same column, a row ↔ its button ↔ the next column's row), which the compact
  grid (`CompactTile`, every tile's play button in its corner) follows too; the phone's row ▷ is a Low icon
  on every game; `library-scale.mjs --phone [--grid]` measures
  and checks them at 412 × 892 (under 1 ms a step, 3005 / 10 005), `--phone --side` the list at 780 × 360,
  one column beside «Continua a giocare» (Ridisegno 15, r02-l01-libreria-l).
- Navigation in the interface: `app/src/nav.ts`. A screen calls `useNavScope(root, { back, autofocus })`
  and marks its first element with `data-nav-initial`; steps from `emu://nav` and from the arrows / Enter
  move the focus spatially (nearest element in that direction, looked for in the focused element's scroll
  container first; disabled, `aria-disabled`, `inert` and `visibility:hidden` elements skipped), confirm clicks,
  back calls `back`. Scopes are a tree that follows the component tree (provide / inject): the steps go to the
  newest shown child at each level, whatever the mount order. A part of a screen with steps of its own (the
  shell's sections) calls `useNavSection(root, { back, tab })`: the focus still moves across the whole screen,
  and `back` / `tab` bubble up to the screen when the section returns `false` (or has none), never past a
  scope. A screen that works by steps of its own (the C09 screens editor: the d-pad moves a screen) passes
  `own` to `useNavScope`: it sees every step first while the focus moves in its scope, and returns `false` to
  leave one to nav.ts. The focus ring (`data-nav` on `<html>`, design-system/styles/focus.css) shows only while moving without the
  mouse.
- The shell's place is one typed `Route` (`components/shell/route.ts`: section, the game whose details show,
  the arrival a section is opened for (Settings' may name a page under Salvataggi or Cloud, `sub`), the trail of
  places left; `back` is the one Back rule), held by App.vue and passed down as props; no module-level «mailbox»
  refs. Toasts and errors reach the user through `provide` / `inject` (`composables/useToasts.ts`:
  `useToasts`, `useErrorSink`), never through `error` / `notice` emits.
- Streamer mode (`general.streamer`, a per-device switch on the Generale page, off by default): `App.vue` calls
  `startStreamerMode` (`composables/useStreamerMode.ts`), which reads the setting into `lib/streamerMode.ts`; a screen
  that shows a path, a folder or the Drive account takes its text from `useStreamerMode()` (`path`: the file name only;
  `folder`: «Cartella scelta»; the account hidden while `on`), never from its own check, and `errorText` hides the
  `path` / `folder` parameters of an error. Over a game `ToastStack` shows no notice (`visibleToasts`: errors stay);
  the notification centre keeps what Rust recorded. Settings pages still show their values.
- **Settings engine** (`emudome_core::settings`): one static schema (`catalog.rs`, 185 entries on 16 pages in `GROUPS`,
  the package's tree: an untitled first group (Cloud), Gioco, Controlli, App, and «Avanzate» folded into one row whose
  page lists its four pages; key `<prefix>.<key>`, page (its own field: «Motore di emulazione» keeps the `perf.` /
  `cores.` / `adv.` keys, «Schermi e immagine» holds the `fx.` rows and the picture's `video.` rows in the quick menu's order, so a
  reader takes a key's page from the schema, never from its prefix (`useScopedRows`), «Velocità di gioco»
  `audio.ff`, «Generale» the `presets.` rows), kind, default
  (with `default_rules`: another default on one device or for some consoles, first match wins, read by `resolve` at
  the Default level; e.g. `speed.rew` off on phones and for 3DS, Trello #89), accepted levels, per-device flag, platform
  (a row of another device is shown disabled with the reason, except `Platform::Keyboard`, left out of the phone's
  schema altogether: `speed.ffmode`), phase, `show_if` on another row's value, `wired`: whether anything
  reads it, the unwired ones shown disabled with «arrives in a future update» (a wired one needs a reader:
  `every_wired_setting_has_a_reader`), `consoles`: the consoles whose
  games it is about, every one unless restricted (`for_consoles`: the DS / 3DS screens' rows and `pad.lid` the
  two-screen ones, `TWO_SCREENS`)); the interface builds its
  pages from `settings_schema` and never lists settings by hand. A page's console level offers only the consoles
  of its per-console rows (`pageConsoles`, `settingsPage.ts`); a row locked at a level names the levels it accepts
  (`levelsReason`, `lib/settingsModel.ts`); «Mostra solo le impostazioni modificate»
  shows a row changed at the level it is set at while a level is edited (`rowLevel`: the level itself, else the
  strongest weaker one it accepts, so a row only «Tutti i giochi» sets shows at a console too). A change is saved at
  once, so a changed row carries no «Modificato» mark and the page list no count: the row shows only its «Ripristina»,
  and the levels bar «Ripristina tutte» (asked first) while the level edited has a value of its own on any page
  (`anyStoredAt`), which removes them all in one write (`settings_reset_level`, `Settings::reset_level`; a game's
  details use `settings_reset_game`). A key the interface names is a `SettingKey`
  (generated union); one the Rust code reads is a typed constant of `settings/keys.rs`, its default the catalogue's. Levels Default → Global → Console → Game →
  Session; `resolve` returns the value and the level it comes from; a level the entry does not accept is refused
  (`settingLevelRefused`). A value written at a level (or committed from the session) that equals what the weaker
  levels give there, the Default with its `default_rules` included, removes the key at that level instead of
  storing it, so a row set back to its default no longer offers «Ripristina»; one that differs (a game back to the
  default while its console has another value) is stored. Files: `<app data>/settings/{global,console/<id>,game/<console>-<hex>}.json` (synced later),
  per-device values in `<app local data>/local-settings/device.json` (never synced: the DS / 3DS screens'
  `screens.cycle` / `custom` / `ratio` / `gap` / `rot`, `video.scale`, `video.aspect`, the touch layouts and the
  controls' look `touch.tskin` / `topac` / `thide` / `thapt` among them, #196, and the key table's place `pad.ktplace` and the input
  display's `pad.inputdisp` / `pad.idplace`, the places row-less `Kind::KeyTable` holding `key_table::Placement` as text; the
  controller's other `pad.*` sync); atomic writes, unknown keys
  kept, invalid values ignored with a `settingInvalidValue` log; a file that is there but cannot be read is never
  written over (writes to it refused with `settingsReadFailed` until it reads again; the library does the same
  with `libraryReadFailed`, the notifications and the sync index and state with theirs). A write reads the settings
  file again in full first, and the library, notifications and sync stores check theirs with `check_readable`: a
  file made unreadable after it was read (a permission taken away, a lock held elsewhere) keeps its mtime and size,
  and is refused the same way. Every file says its layout (`"$schema": 6`, written on save; none = 0; older ones go
  through `store.rs`'s `MIGRATIONS` in memory: 1 → 2 reads the old touch styles as the new ones, 2 → 3 the old
  `cloud.sauto` as the sync's moments; 3 → 4 is the device file's: once per device, before it is first written as
  layout 4, it takes the values of `DEVICE_KEYS_AT_4` (the keys made per device in #196) from this device's synced
  files at the same level, with their change times, the synced files left as they are for older versions and a
  per-device key never read from them; a synced file that cannot be read moves nothing and keeps device.json below
  4 to try again; a device first started on layout 4 moves nothing, so another device's synced values never become
  its own; 4 → 5 moves `general.accent`'s earlier swatches to the Kit's five accents, and every read does it again, since an older version may sync one back; 5 → 6 drops the touchpad's
  `touch.tfree` / `touch.tbpad` and their change times, from a synced file and from each of device.json's layers) and is read again before use when its mtime or size changed. The
  sync rules as they are today are tests (`settings/tests.rs`, «Sync rules»). Session = the open game's previewed values (the screen
  editor's live preview): in memory, bound to the open game, dropped on close. The store can also commit them to Game
  (all or nothing) or «for every game» (each value to the console, else Global for an entry with no console level,
  and the open game's own value of those keys removed so it sees them); no command calls that.
  A game is its `GameKey` everywhere (settings, saves, library, the interface's `GameId`); a file opened by its path
  is identified first (the library's hash cache, else hashed, with no lock held). Option ids, slider ranges and chips defaults are the final ones (Trello #41, #26); search synonyms
  live in `SYNONYMS` (catalog.rs).
- **The Rust ↔ TypeScript contract** (Trello #73): the bridge's types are generated from the Rust types by ts-rs
  (`#[derive(TS)]`, MIT) into `app/src/generated/` (core types; the shell's DTOs in `generated/app/`), with
  `SettingKey` (the catalogue's keys), `HotkeyId` and `Button` from Rust lists, and the fixtures
  `error-codes.json` / `settings-catalog.json` (each entry's levels and consoles, which the settings tests hold
  the scope bar and the lock reasons against; its `colours`: a colour entry's swatches and default, read by
  `design-system/lib/accent.ts`) / `keyboard-shortcuts.json` (read by `lib/keyboard.ts`) / `console-buttons.json` (the buttons each console's games use,
  `bindings::console_buttons`, read by the key table). `emu.ts` only re-exports them. The files are committed; the contract
  test of each crate (`cargo test -p emudome-core contract`, `cargo test -p emudome contract`) fails when they are
  stale, and `EMUDOME_BLESS=1` writes them again. `app/src/i18n/parity.test.ts` holds the fixtures against the
  message files. `session::Speed` / `Event` are typed through shadow types in `contract.rs` (session.rs untouched),
  held to the real serialization by a test. Still by hand: the command names and argument lists in `emu.ts` and
  `BenchFrame` (the `bench` feature). The generated folder is
  left out of ESLint and Prettier (compared byte for byte).
- Events, every name a constant of `app/src-tauri/src/events.rs` (`<domain>://<event>`; `emu://` the emulator,
  `library://`, `settings://`, `saves://` theirs): `emu://session` (the session's `Event`s), `emu://gamepad-connected`,
  `emu://gamepad-disconnected`, `emu://gamepad-changed` (a `PadInfo`), `emu://gamepad-state` (while watched),
  `pads://mapping-progress` (a `MappingProgress`), `pads://mapping-ended` (a `MappingEnded`), `pads://mapping-unmapped`
  (the `UnmappedPad`s) and `pads://mapping-saved` (the `SavedMapping`s) of the controller setup (#304), `emu://menu`
  (`{ system }`), `emu://nav` (`{ action, system, repeat }`; `system`: Android's back button; `repeat`: a held direction's step again, not a press), `emu://input-display` (an `InputDisplayState`, only while `input_display_watch` is on), `emu://stick-pointer` (a `StickCursor` or `null`: the right stick's ring), `emu://hotkey` (`{ kind, ... }`: fps, slot, speed, turbo, paused, layoutHeld: L3 + R3 under
  the touch layout's placement),
  `emu://screens` (a `ScreenStatus`: the layout shown, the cycle, swapped, the lid supported / closed),
  `library://changed` (`LibraryChanged`: the rows that changed, the families of regional versions, or the
  whole library), `library://scan`,
  `saves://migration`, `emu://effect-error`, `notifications://changed` (the whole list, newest first),
  `cloud://status` (the whole `CloudStatus`), `cloud://progress` (`CloudProgress`: pull G03, push G14, sync,
  a game file moving), `cloud://conflict` (`CloudGameConflict`, G04), `cloud://in-use` (`CloudInUseEvent`, G05),
  `cloud://push` (`CloudPushEvent`: the push after a game closed, or its «Riprova», started / done / failed, #195),
  `settings://changed` (`{ key, level }`), `emu://core-restart` (`{ settings }`: keys waiting for the game to be
  opened again), `emu://bios-fallback` (an `ErrorCode`: a setting asked for system files that are not in place),
  `emu://closing` (`{ phase, purpose, error, step? }`: a game closing, see «Closing with a game open» below),
  `emu://health` (the whole list of `ErrorCode`s of what is not working, see below), `updates://changed` (an
  `UpdateStatus`, #44).
- Health (Trello #79, `app/src-tauri/src/health.rs`): backend failures that change what the user gets are one
  `ErrorCode` per part (`video.api`'s backend missing, or its surface not usable after a change at a game's start,
  `graphicsApiUnavailable`, native video fallen back
  `nativeVideoFallback`, surface `videoSurfaceFailed`, audio output
  `audioUnavailable`, controllers `controllersUnavailable`, a thread that panicked `threadStopped`, a 3DS session that
  wrote into Azahar's own folder `coreSavedOutsideGame`, kept until restart), set and cleared
  by that part; each change sends the whole list on `emu://health`, the `diagnostics` command answers it. The shell
  (`useShellEvents.ts`) toasts each code once while it lasts. The audio thread rebuilds its stream on a stream error
  or a change of the default output (polled every 2 s when no device is forced), retrying with a growing pause
  while none can be opened; every cpal integer and float sample format is played.
- Closing with a game open (Trello #86): the window's X, a quit, `close_game` and opening another game go through
  one pure state machine, `emudome_core::close_flow` (requested → saving → saved → finish; timeout / failed → the
  user's «Wait» / «Close anyway»; a second request while saving is ignored, a quit turns a game close into a quit).
  `app/src-tauri/src/closing.rs` carries it out: `CloseRequested` / `ExitRequested` are prevented while a game is
  open, a worker waits for the session's thread (`Session::stop` / `Session::wait`, which never lets it go by
  itself), `emu://closing` reports `phase` (`saving` / `saved` / `timeout` / `failed` / `closed`) and `purpose`
  (`game` / `quit`) and `step` (the exit write in progress, `gameSave` / `autoSave` / `quickSlot`: the emulation
  thread notes each as `Stop`'s writes start (`Shared::exit_steps`; a core that keeps the save in its own files,
  `SaveModel::CoreFiles`, writes it as it unloads, named `gameSave` after the others: `Session::saves_on_unload`),
  the worker feeds them to the flow (`Input::Writing`) within one poll; the push to Drive is not a step, it runs after the close and says so on
  `cloud://push`), «Saved» stays `saved_hold(purpose)`: for a quit `SAVED_PARTY` (3950 ms, G14's whole `is-done`
  party; written into the contract as `close-flow.json`, read by the design system as `CLOSE_DONE_MS` and held
  against game-open.css by its test), then the app exits (with the exit code asked for); for a game
  `SAVED_VISIBLE` (600 ms), the interface keeping G14 up until its party ended (`useGameEnding`, `flow.savedAt`).
  `RunEvent::Exit`, which cannot be prevented, closes what is left in place (`Session::close`, also a dropped
  `Session`): it waits while a save write is in progress (`Shared::writing`, counted by a `Writing` guard around
  each `Writer` write, the slot record and each I/O worker job; the core's own unload is not counted), and lets the
  thread go once none was for `CLOSE_TIMEOUT` or after `CLOSE_CEILING` (120 s) in all, so a slow disk keeps the
  exit save and a stuck core or disk does not hold the exit forever (`close_now` may wait twice: the open game, then
  one still in the flow). The
  commands that wait or read files (`open_game`, `library_open`, `close_game`, the `saves_*` that touch files) run
  on a blocking thread of the async runtime (`blocking()` in `lib.rs`), never on the event loop.
  Interface: `components/closing/` (`closing.ts` the view, `useClosing.ts`, which also gives the phase to
  `flow.closePhase`; `ClosingAsk.vue` the timeout / failure question, `ClosingOverlay.vue` places it over a
  click shield). G14's scene (`components/game/GameScene.vue`, the DS `GameClose`, state from
  `sceneState.ts`'s `closeStateOf`) shows every close with a game open, the app's too.
- «Chiudere senza salvare?»: the quick menu's «Chiudi il gioco» (its top; «Chiudi» in the phone's sheet) asks first when the game moved since the user's last quick save or quick
  load (any slot), or since it opened if none: `Stats::unsaved` (the `stats` command's `unsaved`), set by every
  frame run (rewinding too), a reset and an undone save or load, cleared by the user's quick save or load; the auto
  quick save the app writes does not clear it, a quick save whose write failed sets it again (`session/io.rs`).
  The question is asked only with `saves.autoexit` off (on, the close saves an automatic save and asks nothing),
  and its text names the save the next open resumes from: the newest of every slot, automatic or the user's (its
  time, with the date when it is not today), or that there is none (the game's own save is all there is), or, when
  the slots list cannot be read, that the latest progress will not be saved; the times are `list_slots`' (count
  `LAST_SLOT`), the records' times. «Salva e chiudi» runs the close flow with `ExitSave::QuickSlot` (`close_game`'s
  `exitSave`: the `.sav` and the game's quick slot as the session holds it, with its thumbnail and record; no
  automatic save). «Chiudi senza salvare» runs it with `ExitSave::Skip`: the `.sav` is written and no state.
  «Annulla» (and B) keeps the game. With nothing to ask the close follows `saves.autoexit`, as the search's other
  game does after its question. Interface: `components/game/closeAsk.ts` (the answers and `exitSaveOf`,
  `resumePoint`, `savedOnClose`: pure), `useGameEnding.ts` (`requestClose`), `CloseUnsavedDialog.vue`. Which slots
  are automatic the interface reads from `generated/save-slots.json` (`isAutoSlot`, `LAST_SLOT` in `emu.ts`).
  The window's X, a quit, Android going to the background, the Drive «in use» answer and abandoning a hung game
  close without asking and follow `saves.autoexit`; so does `open_game` closing a game still open (the interface
  closes it through `requestClose` first).
