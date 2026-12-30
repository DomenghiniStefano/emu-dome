# Known gaps of the prototype

Intentional, for later. Moved out of `CLAUDE.md` to keep the instruction files under their size limit; read this
before working on any area listed here, and update it in the same commit as a change that closes or opens a gap.

- Core options: every `consoles.*` / `cores.*` entry with a real mGBA option is mapped (`settings/core_values/mgba.rs`);
  melonDS DS has a table (`core_values/melondsds.rs`); Azahar has one (`core_values/azahar.rs`: 3DS model, region,
  internal resolution, texture filter, CPU clock, audio engine, JIT, disk shader cache, all applied when the game
  opens again; not mapped: `screens.stereo`, `bios.b3ds`, reasons in that file). `perf.jit` drives
  melonDS DS and Azahar (Trello #99); `perf.shcache` Azahar only, forced on where turning it off crashes (Vulkan,
  title ID 0, #93: `StateLoadBlock::forced_options`, the row still shows the user's value). `perf.frameskip`
  drives mGBA only, `video.res3d` / `video.texf` / `perf.cpuclock` Azahar only; elsewhere their rows are disabled
  with the reason (`CoreProfile::unsupported_settings`). The game's clock (`saves.rtc`, Trello #102) drives melonDS
  DS only (`melonds_start_time_mode` real / relative / absolute, applied when the game opens again): «Shifted» reads
  `saves.rtcdays` / `rtchours` / `rtcminutes` (past 14 days the slider offers only the core's 30, 60… 364, the slider's `values`; one stored between them is kept and the core takes the nearest), «Fixed» reads
  `saves.rtcdate` (`Kind::DateTime`, local `YYYY-MM-DDTHH:MM`, 2000–2099); mGBA and Azahar declare no clock
  option, so the rows are disabled on GB / GBC / GBA / 3DS with the reason. The 3DS rows are phase 3, the current phase
  (`CURRENT_PHASE`), so they are shown on every device, though no desktop release ships Azahar. The interface does not show `emu://core-restart` yet. The «All … options»
  rows (`cores.*all`, still links to nothing) show the count of options the pinned build declares
  (`CoreProfile::declared_options`, measured with `headless --list-options`, held to `cores.lock`'s version by a
  test): 17 for mGBA, 84 for melonDS DS, 32 for Azahar. A core whose count is unknown shows the row's
  text without a number (`settings.<key>.desc`; the count's own text is `settings.<key>.value.count`).
- Settings rows still to come are shown disabled with «Prossimamente», never hidden (no row is of a later phase than
  `CURRENT_PHASE` 3). Values with no reader (`wired: false`): `screens.stereo`, `library.covers`,
  `bios.b3ds`, `online.wfc`; actions nothing carries out: `pad.turbo`, `saves.savedir`, `presets.export`,
  `presets.importset` and the «Tutte le opzioni» ones (`cores.mgbaall`, `cores.mdsall`, `cores.azall`); the value list
  is `the_entries_not_wired_yet_are_these` in settings/tests.rs. Left for 1.x with no row at all, since no frame draws
  them (the one that gets built brings its row, section and texts back, #375): run-ahead, a second screen on another
  monitor, the game's position in portrait (C06 already places the screen), «Strumenti avanzati» (their switch, the
  frame counter, record and replay, cheat search, developer tools), RetroAchievements and Discord presence. Nor is there a
  «Raggruppa per console» row: the library's console chips filter it.
- The action rows carried out are
  `cloud.acct`, `cloud.space`, `saves.space`, `about.ver`, `about.news`, `about.upd`, `about.lic` and `about.log`, and the rows that lead to where their
  feature lives (`settings/rowJumps.ts`, through the shell's `Jump` / `jumpTo` in `shell/route.ts`, provided by
  AppShell with `shell/useShellJump.ts`): `cloud.sgames` the Cloud page (the games are its «Giochi su Google Drive» row),
  `library.hidden` the library with L03's «Nascosti» on (in TV the desk's grid: the shelves leave hidden games out),
  `saves.import` the Saves import with no game chosen, `pad.dev1` / `pad.dev2` C02 at «Tutti i giochi» on the
  first controller / the keyboard (the same test); the preset cards (`presets.preset`) apply their bundle at «Tutti i giochi» after a
  confirmation (`settings_preset_apply`); every other action row is disabled with that reason. E05's «Usa i controlli touch» (a phone with no controller and no keyboard) opens
  Settings › Controlli touch with its `touch.tedit` row lit (`touchSettings`); the editor opens from that row.
- Touch controls (Trello #29): layouts per console and orientation (defaults for GB / GBC, GBA, DS and 3DS, the
  user's own from C06 kept per device), tap / hold / turbo (the repeat is the interface's, about 12 a second: the
  core has no turbo of its own), vibration on Android, `touch.thide` / `touch.tpad`, two built-in styles from the
  tokens («Fumé», dark see-through glass, the default, and «Contorno», the outline alone; all
  colours opaque, each whole control faded by `opacity-pad` 60 % times `touch.topac` (default 100) times its own
  opacity; the old `glass` / `outlines` / `contrast` values read as `smoke` / `outline` / `smoke`, settings layout
  2), compact shapes (the d-pad one cross with arrows, A B X Y round in a 128 diamond, L / R shoulder-shaped, Select
  / Start small pills, the menu a small square), E14. A button's box is what takes the touch; L / R (84 × 36),
  Select / Start (60 × 32) and the menu (36) are under the 44 touch minimum by design and never shrink below their
  own size in C06 (`minSize`); the face buttons (48) and the d-pad (116, the whole box) are not. Not yet: imported skins (our pack format, `.deltaskin`, RetroArch overlays: Phase 5,
  `docs/decisions.md`), more than one control of the same kind (a second, turbo A), a layout per game (#135; the
  touch layout and the screens' placement are per console), the 3DS ZL / ZR and C-stick's own look and default places
  (the model has them, 3DS only: ZL / ZR the RetroPad's L2 / R2, the C-stick the right stick through `touch_stick`;
  no default layout places them, C06 adds them, drawn meanwhile with the shoulders' and the Circle Pad's looks; a
  layout saved before them loads as it was, without them). Every `touch.*` row is phase 1 (#311: each
  reader checked: `touch.tport` / `touch.tland` by `activeLayout`, `touch.topac` by `TouchControl.vue`,
  `touch.thide` and `touch.tpad` by `touchVisibility.ts`, `touch.tlost` by `controllerLoss.ts`), so Settings ›
  Controlli touch shows them all (on the phone; on the desktop disabled with «Solo su questo telefono.»). C06
  opens from the quick menu's «Controlli» and, on the phone, «Altro › Modifica la disposizione» (the open game's
  console), and from the `touch.tedit` row (at «Tutti i giochi» a dialog asks for the console first: GB, GBC,
  GBA, DS, 3DS). The game screens are elements of C06 like the controls (#134): editable frames (C09's
  `ScreenFrame`) moved, resized (size slider, «Mantieni le proporzioni» on by default) and undone like a control,
  never removed, opacity and behaviour disabled. From Settings there is no game: the elements are laid on the
  theme's flat ground (no dot grid, no screenshot), the screens as named frames starting where Rust would place
  them for the layout the game opens with (`screens_phone_start`: the cycle's first layout, not swapped, at 1×);
  with a game open the frames start where the game shows its screens now (the layout cycled to, swapped, the
  frame at its real size, `video.scale` applied; a layout showing one screen of two starts both as «auto» places
  them) and the game itself moves under the frame. C06 keeps one draft per orientation (turning the phone
  and back keeps the edits and their undo; a line suggests turning it until the other orientation was shown).
  «Salva» stores the layout and the screens' placement (`touch.tscreens`, fractions of the whole window, saved
  with `touch.tedit` in one write) of every orientation changed in the editor (else the one the phone is in), for
  that console, on this device only (never synced, by design: a phone's placement does not
  belong on other devices). In game the placement is placed over the whole window (the controls may overlap it)
  while the touch controls are in use, not in what they leave; with the quick menu open its screens, taken
  together, are fitted into the room left (never past their size). Each stored rectangle is the console's screen
  it names; a placement saved by an earlier build while the game showed its screens swapped holds them
  exchanged until it is saved again. Saving a placement over a game showing its screens swapped ends the
  swap (#179): the game then draws them where the editor showed them (the swap lasts only while the game is
  open, so nothing stored changes). Not
  yet: guides only to the window's centre lines (not to other elements' edges); the safe edge (camera, bars) is a
  dashed line, a screen may still go past it; the placement ignores `video.aspect` / `video.scale`; the reset of
  the `touch.tedit` row leaves `touch.tscreens` stored (used only with saved controls) until the editor's
  «Torna alla disposizione predefinita» + «Salva» writes it empty. Under `screens.rot` (phase 2, its row shown) a
  phone placement is turned as a custom layout is, each rectangle turned inside the window, while the editor
  draws it unturned: the editor and the game then differ. To be decided.
- The DS microphone (#419): melonDS DS hears `audio.mic` only while its microphone button is held (its default
  `hold` mode). The keyboard holds it with M; a controller has no default combo (every position beside L3 has one),
  the user gives it one in C03; the touch controls have no microphone button (`touch::ControlId` has no slot for
  one, and drawing it waits for the design), so on a phone without a controller a DS game never hears the blow.
  The 3DS needs none (Azahar's static noise is always on).
- The keyboard cannot move the 3DS Circle Pad or the C-stick: its keys are digital buttons only (`KEYBOARD_DEFAULTS`,
  the `pad.remap` keyboard table); the sticks come from a controller or the touch controls. The in-game key table
  lists both on a 3DS game (#391): with the keyboard in use as «None», with a controller as its own group (left
  stick: Circle Pad, right stick: C-stick, fixed bindings); its touch column does not exist. A controller's
  left stick is the d-pad (`pad.stickdpad`) in the interface and on the consoles without a left analog, never on the 3DS.
- Controllers SDL does not know (Trello #304, desktop): the backend of the guided setup is in
  (`emudome_core::pad_mapping`, `pad_mapping_*` commands, `pads://mapping-*` events, mappings saved per model in
  `local-settings/pad-mappings.json`) but no screen calls it yet (the unknown-controller banner and the setup's
  screens are the next card; `ControlsView.vue` keeps the TODO). The setup asks for the 14 buttons only (face
  buttons by position, L1, R1, L2, R2, Select, Start, the d-pad): a controller set up this way has no sticks and no
  stick clicks until a later version asks for them (a 3DS game needs the Circle Pad). No gamepad-database file of
  third parties is shipped (its licence would have to be checked first). Not run on a real unknown controller yet:
  the tests use a fake pad source, and SDL's joystick calls were only compiled. Android needs no setup (the
  commands answer `padMappingUnsupported`).
- Android controllers (Trello #47): built from Android's input events (`pads/android.rs`, `GamepadInput.kt`) but
  not run on a device yet. To verify there: which physical button a Nintendo-layout pad (Switch Pro, an 8BitDo in
  Switch mode) reports as `KEYCODE_BUTTON_A` (the table reads it as the bottom one, as SDL does); whether Guide /
  Home reaches the app (`KEYCODE_BUTTON_MODE`) or the system takes it; the right stick and trigger guess on pads
  without a key layout file of their own. The battery is read again on a device change, on resume and every 60 s
  while a pad is connected and the app in front (Android 12+; the level only, not charging;
  `emu://gamepad-changed` on a change); rumble (#262) goes to the pad's own vibrators (`InputDevice.getVibratorManager()`, Android 12+;
  `getVibrator()` before) as one-shot effects, `pad.rumble` on every device: not run on a device yet (whether a
  Bluetooth pad exposes its motors to Android at all depends on the pad and its mode; one that does not stays
  still, and the phone's own vibration is not used for the games' rumble; the effects use the default
  vibration attributes, which a system setting for vibration may silence), no gamepad motion sensors; a keyboard or a TV remote that has arrow keys only
  (`SOURCE_DPAD`) is not a controller and stays the system's.
  Not run on a device yet (vibration, the Circle Pad on Azahar). The game is fitted in what the controls leave
  (`reservedInset`, the video inset of `screens::Inset`): upright against the band at the bottom, the whole width
  by default (`video.scale` «fit» on a phone, #105: a GBA 1.5× on a 360 px phone; what the window has left over
  is one band at its top; «Pixel interi» chosen by the user floors the scale again), on the side between the two
  columns, Select / Start / menu in the columns; the quick menu's sheet and side panel keep their own edges the
  same way, measured again when the phone turns. DS and 3DS keep their screens large and apart
  instead (`isDualScreen`, `reservedInset`'s two-screen rule): upright the top screen under the camera (the safe top,
  read from the `safe-*` tokens), L / menu / R in a 36 px strip between the screens (anchored halfway between the
  safe top and the band, `defaultBand`), the touch screen on the band of the d-pad, A B X Y and Select / Start (in a
  column between the clusters, on every width); on its side the screens side by side at the top, 16 px from each
  edge or the camera's notch, 8 px apart, the controls over the strip below and the screens' lower outer corners,
  L / R small in the lower corners. On the S23 as it reports itself (360 × 780, camera 38): the DS band 166, the
  two screens 360 × 270 edge to edge (38–308, strip 308–344, 344–614), 359 × 269.25 on its side; the 3DS band 272,
  its top screen full width; on a 412 × 892 phone 412 × 309 each upright, 418 × 313.5 on its side. With the
  quick menu open the screens follow the menu's inset, which keeps no strip: they join, still filling their room.
  C06 opened over the game sends the inset of the layout being edited instead (`TouchEditor`'s `inset`, the menu's
  `MenuInset.Own`), so the game sits where it plays, again after each step of the edit.
  Native video's «Sfondo ai lati del gioco» cuts one hole per screen where Rust places it (`GameSurround.vue`
  asks `screens_placements` for the window's surface in physical pixels, `lib/surround.ts` `holesClipPath`; #105),
  so the room between two screens apart is painted too; screens that overlap (a custom layout) share one hole,
  their bounding box. It asks again on a resize, an inset, a new frame size or `emu://screens`; before the
  core's first frame it retries every 200 ms and draws nothing meanwhile.
- Regional versions (Trello #102): with `library.versions` on (default), Rust groups them
  (`library::group`, `Library::families`) and sends them with the library and as `library://changed` `families`
  (after a pin, a launch, a game hidden or shown or separated, the switch); the pins are `versionPins` in
  `library.json` (`library_pin_version`), the games the user separated from their group `separatedGames`
  (`library_set_separated`, #192: «Separa dal gruppo» on a version's row and in a game's «…», «Ripristina il
  raggruppamento automatico» on a separated game; a romhack keeps its original's code, so only the user can tell
  it apart). The interface indexes them once per change (`lib/families.ts`, `libraryFamilies`): the
  desk's grid and the TV shelves show one tile per family (a deck behind it, the square «N versioni» tag),
  «Continua a giocare» and the search the versions themselves, and the details' «Versioni» block lists them in a
  fixed order (by region) with «Gioca questa», «Separa dal gruppo» and «Mostra questa in libreria», which switches
  the details to that version. The phone's list and the TV shelves have no «…» (no «Rinomina…», no «Separa dal
  gruppo» there; the details have both). No region rule (`library.region` is gone). Game Boy and Game Boy
  Color are grouped from their header (#301): the identity reads a code `<title>:<licensee>:<J|A>`
  (`identity::gb_code`; the destination flag is the region, Japan or World), and the same title and licensee
  in a GB and a GBC release, or differing in the flag, are one family, the GBC version shown when none was
  launched; no licensee (homebrew) or an unknown flag is never grouped, a hack of a game keeps its header
  (use «Separa dal gruppo»), and a game whose title differs between releases is not grouped. The details'
  «Codice del gioco» shows that code. On a TV shelf the
  focused cover's ring hides most of the deck behind it.
- Window, video and audio settings (Trello #100): `video.winsize` «free» remembers the size the window had at the
  first close or quit request of the run only (a close the user cancels still counts, so a resize after it is not kept;
  a crash keeps the one before; the position is not kept); `video.api` applies when the next
  game starts (the GPU opened again between games; the native renderer that could not start at all is not
  tried again on the new API until the app restarts; not tried on a device yet, D3D12 then OpenGL on the same
  window first: Windows restricts GDI presentation on a window that had a flip-model swapchain, which would be a
  black picture with no error), and its «Automatic ({api})» names the API only once the GPU is in use (`video_graphics_api`: plain
  «Automatic» on the webview path before a game renders on the GPU); `audio.out`'s row asks for the devices every 3 s
  while it is shown, on every platform, Android included (cpal has no notice of a device coming or going).
- `video.path` Compatibile (#472) starts in the canvas with the native renderer still made under it, so the quick
  menu and Settings switch live: starting that way on Windows has not been run on a device (the open «transparent
  window in webview mode» of `docs/fase0-esito.md` may show), and it cannot get around a crash or hang while the
  native surface is created; only `EMUDOME_VIDEO=webview` does.
- 3DS touch screen: a 3DS game's touch screen reaches Azahar as `RETRO_DEVICE_POINTER` (the same stylus path as the
  DS, gated on the screen status's `dualScreen`; the mapping is tested against Azahar's `mouse_tracker.cpp`, read in
  2126.2, not against the running core: no 3DS game has touched it on a device yet). The touchpad of Trello #244 (the
  free room or the bottom screen as a stick) was dropped by the redesign; settings layout 6 drops its stored keys.
- DS / 3DS screens (Trello #28): layouts, swap, custom layout per console or game, rotation, lid, touch through the
  layout, both video paths, and their interface: the quick menu's swap and lid tiles, the layout card of «Schermi e
  immagine» (stepping shows the layout at once and writes `screens.cycle` turned to start with it for the game, the
  layout it opens with; the package's screen choice with previews is not built), the C09 editor
  (`components/screen-editor`) and the «Coperchio chiuso» chip. The `screens.*` rows are phase 2 (`screens.custom`
  phase 1, #111; `screens.stereo` phase 3, not wired), so Settings › Schermi di DS e
  3DS shows them while `CURRENT_PHASE` is 3, on every device. The `screens.custom` button opens C09 at the page's scope
  for DS / 3DS (a console or a game), and at «Tutti i giochi» or a one-screen console's scope a dialog asks for DS or
  3DS first and saves for that console. With no game the screens are named placeholders over the dark ground (no
  screenshot behind them). The editor's «Salva» stores the layout at its scope and drops its own preview. It draws the
  rectangles unturned: with `screens.rot` set, the game shows them turned as a whole. The «Coperchio chiuso» chip (top
  left, never takes a touch) only shows the lid; it opens again from the quick menu, L3 + Select or F7. The lid exists
  on melonDS DS only (its L2 + Y chord, pressed by the shell for 6 frames the core runs, then let go for 6, one press
  at a time, so a press asked while paused reaches the core when the game runs again (#166, `emudome_core::lid`): the
  game sees Y in those frames, and the shell's «closed» is its own count, not read back from the core. melonDS keeps
  the lid out of its states (`NDS.cpp`: `TODO: save KeyInput`) while a sleeping console's state stays asleep, so
  EmuDome records the lid beside each state (`SlotMeta.lid_closed` in `slotN.json`, from the shell's count) and a load
  puts it back through the same chord (`Event::StateLid`, `screens::restore_lid`): a state saved with the lid closed
  (with `saves.autoexit` on, closing the game with the lid closed writes the automatic save so) opens with the lid
  closed again. A state written before the record was kept leaves the lid as it is (open and asleep, black, until the
  lid shortcut twice), and «Annulla il caricamento» does not put the lid back, nor does rewind); Azahar has none
  (`pad.lid` unsupported on 3DS). The screen effects run once on the whole frame, so a curved CRT bends the frame as
  the core stacks it, not each screen. `pad.pointer`'s right stick is the stylus on the DS (#286): a ring in the accent
  colour is its placeholder look (the final one is the owner's), the click R3 touches (R2 when `pad.mod` is r3),
  `pad.dead` is its dead zone, and on the 3DS the option is disabled with its reason (the right stick is the C-stick:
  no way to share it was decided). `pad.gyro` = `right_stick` reads the same stick, so a DS game with both set tilts
  and aims at once. The phone: `auto` («Automatica») is the first of the phone's cycle, so a phone's game opens with
  its screens apart and filling the width; `vertical` and `side` are left out of the phone's default cycle (`auto` is
  each of them in its orientation) and stay choosable in the cycle's setting. Every game on a phone, one screen or two,
  fills its room by default (`video.scale` «fit», #105); «Pixel interi» chosen by the user floors the scale there too.
  A cycle already saved by the user (a Console or Game value of `screens.cycle`) keeps its own first layout. The C09
  editor's «Parti da» has no «Automatica» start (it starts from the four fixed layouts, composed at the device's
  `video.scale`).
- TV mode (#30): Saves, Controls, Cloud and a game's details are the desk's screens drawn at the TV sizes (the
  density's `--d-*` values), not a layout of their own. Settings in TV
  has no «In primo piano» (T01), no search field (Y opens the search everywhere) and no «Mostra solo le impostazioni
  modificate»; a text and the game folders keep the desk's row scaled up; on a row that changes in place ◀ ▶ are
  the row's, so the pages are reached with B (or left from a row that does not take them). A section's own L1 / R1
  (the settings levels, the controls tabs) comes before the section switch; a settings page with one level lets
  it through. The
  library's banners (unreachable folders, the scan, «N giochi aggiunti») are not shown over the shelves. The
  search (Y) has no on-screen keyboard: the Kit gives the d-pad and A to one, EmuDome has none of its own and
  Windows shows none, so in TV the query is typed on a physical keyboard (an in-app keyboard is a card of its
  own).
- The phone (#29, the shell's half): the tab bar upright, the rail as a column on the camera's edge on its side
  (`screen.orientation`), Settings in one column upright (`settings/settingsPane.ts`; its scope card scrolls with the
  page instead of sticking, upright and on its side), the saves' pages in one column upright and on its side («Tutti i
  salvataggi», whose rows open the game's details, and «Importa un salvataggio»), a rail item or tab always opening its
  section at its root (the Library's grid even with details left open behind another section; the section shown, picked
  again, mounted again: `route.ts` `pickSection`, `AppShell.vue`), the quick menu (a sheet upright, grown or closed by
  its handle only, not by dragging its body; a side drawer on its side; a tap on the game resumes; «Rendi rapido» makes
  the chosen slot the game's quick slot with `set_slot`, the same slot the shortcuts move, kept per game in its saves
  folder: `emudome_core::quick_slot`), E13's warning (`storage_status`), Android's back at the shell's root. The
  library on the phone (`library/LibraryView.vue`, the same view as the desktop's): «Aggiungi giochi» in the shell's
  top bar, the banners, «Continua a giocare» (the games played last), then «I tuoi giochi» with the console chips
  (short names) and «Ordina e filtra» in the block's head (`LibrarySortButton`); the games as a list (the default) or a
  compact grid with no buttons on the tiles, as `library.view` says (per device: the list on a phone, the grid
  elsewhere); on its side «Continua a giocare» is a column on the left and the games are beside it. Each row's ▷
  resumes a game played before, else plays it (`libraryView.ts` `resumes`). On the phone the shell has no
  cover-coloured haze (the desktop and TV keep it), and its top bar has a search icon in place of the field, so no Ctrl
  K. The keyboard's keys (C01's «Tastiera» card, C03's fullscreen row, E05's button, G06's Esc, the search's F11) show
  on the phone only once a physical keyboard has been used in the run (#118, `lib/inputMode.ts` `keyboardSeen`; E05
  then names the touch controls instead); G06 names Home there only with a controller connected, and with neither does
  not show (`game/quickMenuHint.ts`). The Settings descriptions that name keys (`video.fps`, `speed.ffmode`,
  `speed.rew`) are catalogue texts and still name them on the phone. Not yet: the «…» menu (favourite, hide) on a row
  or a compact tile (in the game's details only). The safe areas, the camera side and `moveTaskToBack` are checked
  headless and by review only, not on a device yet.
- «Cartelle dei giochi» (#471, `components/settings/FoldersPage.vue`): a page of Settings › Libreria, not a place
  of the shell of its own, so the Navigation shows Settings while it is open. A search shows one indeterminate bar
  on every reachable folder: the scan counts no files per folder, so the design's «128 di 412 file» is not there.
  TV has no «Annulla» after «Scollega» (its Snackbar has no action) and no «Apri»; the phone has no «Apri». A
  picked Android folder unlinked keeps its read permission until the Snackbar is gone, or until the next start
  when the app ends before (not run on a device yet). Chosen again through the picker while that Snackbar is still
  up, it can lose the new permission if the release lands between the picker and the add (the shortcut at
  `library_release_folder`); it then reads «permission taken back» and is chosen again from there.
- «Cartella dei salvataggi» (#511, `saves.savedir`; `emudome_core::saves_move`, `app/src-tauri/src/saves_folder.rs`):
  the computer only (on Android a picked folder is a document tree and the cores take a path). Quitting during a move
  does not wait for it: the journal and the single commit keep it safe, and the next start goes on or leaves the saves
  where they were. A link (symbolic link, junction) inside the saves makes the move fail with the generic disk cause,
  not a reason of its own. The copy is checked by size + MD5 read back after the flush (the system's cache, not the
  medium), and the old copies are removed by size + modification time. While a game runs, the saves' folder is not
  watched: a folder deleted (not unplugged) in the middle is made again by the game's next write; the check is at the
  game's open and at each save command. The marker of a chosen folder (`.emudome-saves`) is recorded only for a
  folder that was there when chosen: a location written for a folder not made yet, or before the marker existed,
  takes any folder at that path. A location file that reads again later (a disk holding the app's data plugged back
  in) is seen at the next start, not at once. Moving back to EmuDome's own folder sets aside what an earlier move
  left there before the copy is checked: a copy that then fails leaves that set-aside folder beside it, whole.
- «Gestisci lo spazio» (#29, S1–S3; `components/storage/StoragePage.vue`, `app/src-tauri/src/storage.rs`,
  `emudome_core::storage`): opened by E13's button (the shell's jump `manageSpace`) and by Settings › Salvataggi's
  `saves.space` row, in the page's place like the licences page, on every device. The space card (free / total, the
  bar of games / quick saves / EmuDome's other files / other apps), the games here from the heaviest, «Altri dati»
  (quick saves «Scegli», screenshots «Apri», temporary files «Svuota»). «Togli dal telefono» («… da questo
  dispositivo» off the phone) only for a game file in `<app local data>/games/` (a Drive download) that Drive has
  (the shared list of the games on Drive, read once if none is fresh; the button shows once it
  answered); the game stays in the library
  unavailable (faded) and «Giochi su Google Drive» lists it with «Scarica». A game of the user's folders shows
  «In <cartella>» and, on the desktop, «Apri la cartella» (`emudome_platform::open_folder`; Android: no button).
  Every deletion asks first (whatever `general.confirmdel` says) and never touches `game.sav`, backups or a core's
  own files. Temporary files are the document links (`<cache>/content`, Android), a Drive download's leftover
  temporary file older than an hour, and Azahar's shader cache (`<game>/Azahar/shaders`, with `vulkan/` and `pipeline/` inside, seen on a
  device) of a 3DS game not open. Not yet: the screenshots gallery is per game
  with its own selection, not the details' look. Sizes are kept for 30 s (`SizeCache`; every deletion forgets the
  entries it touches before it answers); the bar counts only the games on the data folder's volume (`same_volume`:
  `st_dev` on Unix, the drive prefix on Windows, so a folder mounted inside a drive is not told apart; a game whose
  volume is unknown, a picked document, counts here), the others stay in the list.
- Audio off 1× follows `audio.ff` for fast forward and slow motion alike (no separate slow-motion setting).
- The quick menu changes, for the open game, the rows of «Schermi e immagine», the cheats, the speed, its tools,
  the quick saves and the touch controls: no remapping (C02 lives in the shell, which a running game does not show),
  audio or input settings; `video.surroundImg` is picked in Settings only; the Game Boy palette is set for the game
  but applies when the game opens again, with no way to reopen it from the menu («Riavvia» resets the core, which
  keeps its restart options).
- Search and notifications (#32): one palette opens from the shell only (Y, Ctrl + K), not from the quick menu.
  The controller's shortcuts are disabled
  with «Apri un gioco per usarla» (only fullscreen runs) and a setting opens at «Tutti i giochi». The notifications
  (#386 part 1): saves not uploaded, two versions of a game's saves, played on another device, games found, an update
  ready, news, a part not working, and «sincronizzazione completata» (#329: files up and down, from «Sincronizza ora»
  and the full sync after a sign-in, only when files moved, a newer one replacing an unread older one; the light sync
  at start counts only its settings file, never the pending pushes). A «cover not found» notice does not exist: EmuDome
  does not look covers up (`docs/decisions.md`). Part 2, the system notifications: Windows' toasts are done (a notice
  arriving while EmuDome is not in front, with the game's cover, latest screenshot and the action's button; only while
  EmuDome runs). Android's (#390: the cover, else the latest screenshot, as a large picture, amber, the action's
  button) is built but not run on a phone yet: the moment it is asked (the interface's `document.hasFocus()` while the
  activity is paused) is unchecked there; the important notices' picture blurred from the cover's colours is not built
  (no image processing for it); the small icon is the system's information glyph (EmuDome has no monochrome mark yet).
  Linux shows none.
- Cores are pinned (`cores.lock`: commit, URL, sha256; Trello #71) and packages list only those files with their
  licences and `cores/SOURCES.md`. mGBA for Windows and Android is built by EmuDome from the pinned source archive
  of the commit the buildbot built (Trello #88, `scripts/build-mgba.ps1`): reproducible, but only with the toolchain
  `cores.lock` names (another one builds other bytes and is refused), so the built files are published in our GitHub
  release `cores-mgba-7a12d6d` (Trello #95, `built.release`) and every other machine downloads them from there
  (a new pin: `docs/release.md`). mGBA for Linux is still the libretro buildbot's `latest/` (`url_stable: false`):
  packaging refuses it unless `EMUDOME_ALLOW_UNSTABLE_CORES=1` (local test packages only) until it is built on Linux
  (Trello #92). melonDS DS for Android is built by EmuDome too (upstream's asset has 4 KB pages,
  refused by Google Play), from v1.4.0's source archive and the pinned archives of the libraries its CMake fetches
  (`build.dependencies`, configured with `FETCHCONTENT_FULLY_DISCONNECTED`), published as `cores-melondsds-f394adb`;
  its Windows and Linux files are still upstream's release assets. On Android it logs «Failed to allocate memory
  using ftruncate! (Invalid argument)» at start (#165): melonDS's fastmem area (`ARMJIT_Memory.cpp`) is made
  already sized by `ASharedMemory_create`, and the `ftruncate` it runs after on every system fails on that
  ashmem descriptor (not a regular file); nothing reacts to it, the JIT and fastmem stay on: harmless, unchanged
  upstream. Azahar is packaged in Android APKs, release and debug (`ship`; its Windows entry is `ship_debug`: a Windows
  debug build finds the DLL in `cores/`, no installer carries it): built by
  EmuDome from its cleaned source tarball (`azahar-2126.2-emudome-src.tar.xz`: the official unified tarball with the
  patches of `patches/azahar/` applied, and without the key blob, ClCertA and LibreSSL files; `scripts/azahar-source.mjs`
  makes it again byte for byte, `cores.lock` `source.clean`) and the key blob off; it and the library are in the EmuDome
  release `cores-azahar-219d743`, and the fetch makes the cleaned source itself when that cannot be downloaded. The
  open source system archives' provenance (Mii data, country list) and the source offer are settled (#260 / #268). Upstream's libretro builds are not used anywhere (they carry the 3DS keys and
  ClCertA, and link LibreSSL). The emulated http:C service has no HTTPS, and with no ClCertA in
  the user's own system files it reports it missing: a game's online features that need them fail as on a console
  offline. 3DS has no core in a desktop package (a desktop release says `coreUnavailable` for a 3DS game), and none
  on Linux at all (no build there yet); a Windows debug build loads the `azahar_libretro.dll` that
  `./scripts/fetch-cores.ps1 -Cores azahar` puts in `cores/`, unchecked against `cores.lock` (the fetch checks it).
  The Android build was not run on a device yet.
  A core this build does not ship for its platform (`cores.lock` `ship` off, a `ship_debug` entry in a release,
  or no build there; `emudome_platform::core_shipped`) and no folder holds is `CoreLookupError::NotShipped` in a
  release and on Android, and opening its game says `coreUnavailable` («Nintendo 3DS isn't available on this device yet»), not a
  reinstall; a desktop debug build without the file keeps `coreNotFound` (the fetch hint). The library still lists
  those games with «Gioca» enabled (showing it disabled with the reason needs a design). The Gradle side of the lock builds
  (`scripts/android-build.ps1`: melonDS DS packaged, sha256-checked) but was not run on a device yet, nor was the
  source-built Android mGBA. 16 KB pages (Google Play, `docs/release.md` «Android: 16 KB pages»): the APK stores
  its libraries 16 KB-aligned, `libemudome_app.so` links with 16 KB pages (`.cargo/config.toml`), mGBA and the
  NDK's `libc++_shared.so` are aligned, and melonDS DS for Android is now EmuDome's own build of the
  pinned v1.4.0 source (`cores-melondsds-f394adb`, 16 KB-aligned).
- The new mark's Android launcher icon and themed icon (#503) were not tried on a phone yet, nor the startup's
  hand-over: the system splash (Domì asleep) kept until the WebView has painted, its icon raised to the page's
  splash (MainActivity.kt), and on the first run whether the page's Domì clock waits while the first draw is held.
- Releases (`docs/release.md`, Trello #44 / #50): no `main` branch and no tag yet, no release built. Windows: a
  per-user NSIS installer, data kept on uninstall unless the uninstaller's box is ticked, unsigned (SmartScreen).
  Linux: AppImage and deb targets, never built (no Linux here; mGBA for Linux unpinned, #92). Android: `-Bundle`
  builds the AAB, run only as `-DryRun`. Updates: Tauri's updater from GitHub Releases' `latest.json`, signed with
  the update key (made outside the repo); a build without `EMUDOME_UPDATER_PUBKEY` cannot update itself. Android
  updates through Google Play's In-App Updates (#209): `UpdateBridge.kt` was written on a PC that cannot compile
  Kotlin, its first compile is the stage build. On a Galaxy S23 an update installed while EmuDome is in front
  ends the app (#215), so «Aggiorna l'app» opens EmuDome's page in the Play Store instead; that path has not been
  run on a phone yet. `general.updates` = automatic cannot download without Play's sheet, so it offers like
  «ask first» there. Its TLS
  is the system's (`native-tls`), not rustls, until `webpki-root-certs` is decided on
  (CDLA-Permissive-2.0). X06 is a functional placeholder until it is designed; no frame draws the licences page
  and «Novità» (built of the Kit's parts); the licence texts are read from the package (a development build reads the repo's files; on Android they are the APK's assets, #322: not seen on a phone yet).
  `about.log` goes through the same save dialog as the saves' «Esporta…» on Android too (#314, not run on a phone yet). «Novità» (#209): the
  notice of a new version has not been seen on a phone yet; Google Play's «What's new» in Italian (`whatsnew-it-IT`) is uploaded whether or not the store listing
  has Italian, which only an upload can tell.
- The game key migration (Trello #70) leaves in place, and reports, what facts cannot give to one game (a file name
  shared by several library games, no library game, the new place already taken); the app no longer reads those.
  The core's save directory is now the game's own folder, so melonDS DS's DLDI / DSi SD card images are per game
  (`saves/nds/<hex>/melonDS DS/`); an existing shared `saves/melonDS DS/` is left untouched and not read any more.
- Rewind has no sound while it plays back, and shows a «Riavvolgimento» chip in the HUD (`emu://hotkey` `rewinding`,
  #296). Screenshots of a DS or 3DS game are saved as shown (#297): both screens in the layout on screen (arrangement,
  gap, swap, rotation, proportions) at the console's own pixel scale, composed on the CPU by the I/O worker, with no
  window size, smoothing or screen effect; with the default layout that is the core's frame itself. `auto` and the
  custom / phone placements take the window's proportions, a computer's 16:9 where they are unknown. The cover
  «Da uno screenshot» reads the saved file, so it frames the as-shown picture (a core-frame copy for it is not kept);
  the user frames it in «Adatta la copertina» when one becomes a cover (#85).
- Covers from a screenshot or an image (#85): the screenshot toast's «Usa come copertina» is a button for the mouse
  and touch; in game the controller has no way to press it (the cover is still reachable from L12 «Da uno
  screenshot»). A pressed one opens «Adatta la copertina» with the quick menu or once the game has closed. Zoom on
  the controller is L1 / R1 (LT / RT reach the interface as the level steps, which «Adatta la copertina» does not
  use); no pinch zoom on touch (the slider). The
  picked image is kept in memory until used (one at a time). Covers are not synced
  (#31). The old screenshots the move could not give to one game stay in `saves/screenshots/` (listed in
  `migration-85/report.json`, not shown in the interface).
- Core host (#78, #46): hardware rendering is Vulkan only, for Azahar (`Renderer::Vulkan` when the app's device
  is on Vulkan, else software with `hwRenderFallback` in `emu://health`); OpenGL (melonDS DS upscaling) is refused.
  Every Vulkan frame is read back into `Shared::frame` (the native renderer does not sample the GPU frame yet); a
  readback slot that another thread's poll of the device mapped is published before its buffer is used again
  (`Readback::free_next`), else the copy into the still mapped buffer fails the submit and the frame is lost.
  On Android (A71: Adreno 618, Android 13, a debug APK) a retail 3DS game runs on the app's Vulkan device: title
  and 3D menu at 59–60 core FPS, 57–59 presented, about 1 GB PSS (619 MB native heap). With its shader cache still
  cold it runs at 25–30 FPS for about a minute and stalls for longer than 5 s at a time; the interface's hang
  detection takes the limit from the core (`CoreProfile::stall_ms`, `GameInfo.stallMs`: 30 s for Azahar, 5 s for
  the other cores, Trello #248), so those stalls no longer show E11 (a really stuck Azahar shows it after 30 s;
  how long the longest stall is, is not measured). Not measured yet: long play, audio, heat.
  Azahar 2126.2 crashes on a state load (and with its disk shader cache off) for content without a title ID
  (`.3dsx` homebrew: its pipeline cache is skipped for title 0). Guarded until Azahar fixes it (Trello #93):
  `core_profile::state_load_block` (Azahar + Vulkan + `n3ds::title_id` 0) makes the session refuse every load, the
  resume of the newest save, «Annulla il caricamento» and rewind with `stateLoadUnsupported` (rewind records nothing),
  and `GameInfo.stateLoadBlock` has the quick menu's Carica and the resume question's «Riprendi» disabled with the
  reason; saving works. The issue text for Azahar: `docs/upstream/azahar-vulkan-state-load-title-id-0.md`. A core's log lines (`GET_LOG_INTERFACE`) longer than 1023 bytes
  are cut (` [...]`); `GET_LANGUAGE` always answers English; `SET_MESSAGE` is
  logged, not shown; the memory map (`SET_MEMORY_MAPS`, #412: mGBA and melonDS DS send it at load) is accepted and
  copied into `Shared::memory_map`, but nothing reads it yet (achievements and memory tools would; the cheats do not
  need it, the cores apply their codes themselves through `retro_cheat_set`). Before #412 it was refused on every
  platform, and melonDS DS logged «Frontend refused the memory map; cheats and achievements may not work». Two kinds
  of ERROR line from melonDS DS are expected and harmless. «PCap: …» («PCap: init failed», «Failed to load libpcap.
  Falling back to indirect mode.»): its Wi-Fi looks for libpcap to bridge the emulated Wi-Fi to the host's network;
  Android has none and a Windows without Npcap neither, so it falls back to its indirect mode, and local play is
  unaffected. «Failed to allocate memory using ftruncate! (Invalid argument)» (Android only: the Windows build maps
  its JIT memory with `CreateFileMapping`): melonDS's JIT memory (`ARMJIT_Memory`, built with every emulated DS,
  whether `perf.jit` is on or off) is an Android shared-memory region that `ASharedMemory_create` already makes at
  its full size; melonDS then calls `ftruncate` on it as it does on Linux, which an ashmem descriptor refuses with
  EINVAL, and it only logs that and goes on mapping the region, which works (a failed mapping would stop the game
  from running). JIT and fast memory are therefore unaffected (melonDS's `ARMJIT_Memory.cpp` and the strings of the
  shipped core; not measured on a device). The sensor interface is fed by the one source `pad.gyro` chooses (#275: a pad's
  gyroscope on the desktop, the right stick as a tilt; `off` declares no sensor, so the core keeps its fallback). Still
  missing: the phone's sensors (`phone`, #274), which reads as `off` and is shown disabled with its reason. The row offers `mouse` only on the desktop and `phone` only
  on Android; `controller` stays everywhere, and without a pad with a gyroscope it is `off`. The mouse tilt (#396) uses the
  window's movement without locking the pointer: it stops at the screen's edge, and the cursor stays visible. The gyroscope unit Azahar expects and the pad axes
  are not checked on a real pad or game (sources: `docs/feasibility-hw-render.md` «Sensors»).
  Azahar's path limit (#94) is guarded for the NAND tail only: what it creates at load (`n3ds::SAVE_DEPTH`, measured
  on homebrew). The SD-card tail, the saves a retail game writes on the emulated SD card while it runs
  (`Azahar/sdmc/Nintendo 3DS/<32>/<32>/title/...`, names chosen by the game, deeper), is not covered: it cannot be
  measured without a retail game, and EmuDome never uses Nintendo material (#97). It matters only on Windows with the
  long-path policy off. To measure it in a manual test, with one's own decrypted game in the installed app:
  play until the game has saved, close it, then in PowerShell, with `$g` the game's folder
  (`<data>\saves\3ds\<hex>`), `Get-ChildItem -LiteralPath $g -Recurse -Force | Sort-Object { $_.FullName.Length }
  -Descending | Select-Object -First 2 @{ n = 'tail'; e = { $_.FullName.Length - $g.Length } }, FullName`; the
  deepest folder's and file's tails become `SAVE_DEPTH`'s SD entries (with the game's names replaced by the longest
  the format allows). A game folder that cannot be created refuses the start (`saveFolderUnavailable`); a folder
  Azahar still cannot use makes it fall back to its own user folder (`%APPDATA%\Azahar` on Windows,
  `emudome_platform::azahar_user_dirs`), which the app sees only after the session, by comparing that folder's
  entries before and after (`n3ds::fallback`, `coreSavedOutsideGame` on `emu://health`, read only): a write there by
  another program (the standalone Azahar) during the session looks the same, and nothing is moved back.
  Cheats (L08, #287) have a backend (mGBA and melonDS DS; none on the 3DS, Azahar has no libretro cheats) and a
  functional placeholder tab in the game details (a switch per code, add, import a `.cht`) that the quick menu
  shows too, as its «Cheat» page (the same panel, a switch applies to the running game); the designed L08 (editing a
  code, code types, sharing between games) is not built, and no real game has been run with a code yet (an Action
  Replay type-0 code moves a box of the DS test ROM on Windows, `tests/nds_cheats_rom.rs`, #413). Patches (L09)
  have a backend (`emudome_core::patch`, #289: IPS, UPS and BPS applied in memory, the patch files and their order
  kept per game, the patched game's identity from the patched content) that nothing calls yet: opening a game applies
  no patch, there are no commands and no tab (#120), and no real hack has been run. The 3DS has none. Screen effects run on the native video path only.
- Google Drive sync (Trello #20 backend, #31 wiring; `crates/emudome-sync`, `app/src-tauri/src/cloud.rs`): tested on
  `FakeDrive` and a local mock server, never against Google by the checks (`drive_probe` and the app's real sign-in
  are manual tests; the short request limits and the retry on a new connection are not measured on a phone yet).
  Wired: pull before launch (in the open, before anything reads the saves; «Gioca senza aspettare» ends it at once,
  a Drive request under way abandoned, a file being written locally finished first), the «in use» marker and its heartbeat
  while the game runs, then «closing» with the push's progress and «not uploaded» when the push fails or the settings
  leave it for later (#195: another device waits in its starting scene, or asks), push after exit (background, after
  the exit writes; the close never waits, a quit on the desktop waits up to 60 s with the window hidden; a game is pending
  in `sync/state.json` from its open until a push goes through, so a cut push, a quit or a crash is redone), what waits
  is retried by itself while the app runs (`emudome_sync::retry`: pending pushes, and a sync that did not go through,
  owed in the same file; no connection: from 30 s, doubling up to 5 min, and at once when the system says a network is
  back; Drive full: its space asked every 15 min, nothing uploaded until it fits; access expired: after something goes
  through; the open game and what the settings hold back are left alone), at start the pending pushes, the settings and the library list (after a sign-in every game's saves
  both ways, as «Sincronizza ora»), «Sincronizza ora» (every game's
  saves both ways, not the open game's), game files up / down / to Drive's trash on request only, G04's
  answers; «Sincronizza ora» and a game file going up or down stop with their X (`cloud_cancel`). What moves is
  `cloud.ssaves`, `cloud.squick`, `cloud.ssettings`; when, one setting per moment: `cloud.spull` (before a game
  opens), `cloud.spush` (after it closes; off: it stays pending), `cloud.speriod` (off / 5 / 10 / 30 minutes while
  it runs, with no notification: what the session last wrote, its periodic automatic save and in-game save; a background app
  keeps pushing, unchanged files cost only the listing), `cloud.sbg` (phone: Android going to the background with
  a game open pushes its flushed saves, `push_running`; the marker and the pending entry stay), `cloud.sstart`
  (at start), `cloud.swifi` (phone: every automatic moment waits while Android says the active network is metered,
  `CloudBridge.network`; what the user starts goes on any network). With no network at all (airplane mode, no
  validated internet) a game opens at once with no in-use check, pull or marker claim, whatever `cloud.swifi`
  says (`emudome_sync::service::reach`); the push after its exit is still tried and the game stays pending. Settings files
  of layout 2 read `cloud.sauto` = `manual` as every moment off. `cloud.acct`, `cloud.space`, `cloud.sgames` are
  the account, space and games rows. Screenshots do not sync (they live outside the game's saves folder), nor does a core's device cache
  (Azahar's `Azahar/shaders/`: specific to the GPU and driver; files an older build already put on Drive are put in Drive's trash by the game's next sync, only
  those paths; a game with nothing local and nothing but a cache on Drive keeps it until it is synced). Pulled
  settings reach the open screens as `settings://changed` only for the files the settings store had read (a file no
  screen showed yet is read fresh when asked), and only after the whole sync, saves included: settings pulled at the start
  of a long «Sincronizza ora» reach the open screens when it ends. Not yet: a game file going up reports its progress at each 8 MiB chunk (none inside a small multipart one); a game file's
  resumable upload goes on after a restart (#332: its session is kept in `sync/state.json` as `uploads`, asked where it stands, resumed if the file is the same size and MD5 and the request the same; a session older than 6 days, a file changed, a 404 / 410 or any odd answer begins again; the X gives it up), but a big save or state file (a `Content::File` pushed by the `Syncer`) does not keep its session yet, only resumes within its call; the
  download compares the file's size plus 64 MiB with the room on the games folder's disk before it starts (`cloudDownloadNoRoom`, #331;
  a disk the system cannot read goes on unchecked, logged; the room is only measured once, not held while the file arrives); `games()` lists every app file
  in one `list_all` and downloads each device's library list (one request per device, 4 at a time; a test holds
  the count, #190): many devices still mean many requests, and nothing lists them only when needed. A game file
  that reached Drive just as its X was pressed is there although its row says it is not, until the next list. Deletions never travel (a
  file missing on one side is copied back). The side background images (`<app data>/backgrounds/`) are not synced,
  so `video.surroundImg` is per device; a name whose file is missing draws the built-in background (`GameSurround.vue`)
  and is logged. The screen layouts (`screens.*` of the DS / 3DS, `video.scale`, `video.aspect`) and the touch
  controls' look stay on each device (#196, for now): a device that ran an older build took them from Drive, so its
  first start on layout 4 keeps the values its synced files held then, which may be another device's. `changes.list` is implemented but no run uses it yet. Android (#137): the sign-in goes through
  Google Play Services' authorization (`Auth::with_system`): no refresh token, only a flag that a grant was given;
  an access token is used 50 minutes (the system gives no expiry) and a 401 clears it; a phone without Play
  Services answers `cloudSignInUnsupported`; the TLS roots are Android's own store (`root_certificates`). Not run
  against Google by the checks, and it needs the Android OAuth client in the Cloud project (#49). Linux: the Secret Service backend is not compiled or tried on this
  machine. The browser page after the sign-in shows the texts `cloud_sign_in` receives from the interface.
  EmuDome's folder (`emudome_sync::root`, docs/decisions.md): found by its tag; choosing another folder forgets
  the index's base, so the next sync asks about every file that differs on the two sides (nothing is overwritten).
  Two devices that each made a folder before seeing the other's keep their own until the user picks the other
  (`cloud_folders` lists both; nothing merges them); a device that skipped the question uses the oldest. The
  folder question is asked again at the next start when the app quit before it was answered (no folder
  remembered, nothing synced yet); nothing moves while it is open.
  The folders under it (`emudome_sync::layout`, #186) are named by console and game title and found by their
  `appProperties`: a build older than #186 looks for `gba/<hex>/` by name and makes a new folder beside the
  renamed one (no fallback for older builds, by choice: every device is updated together). Two devices making
  a game's folder at the very same moment make two; the oldest is the one every run uses after that (the other
  keeps its files on Drive, nothing merges them). A game folder moved by hand into another EmuDome folder is not
  that folder's (its `root` tag names the first one). A folder keeps the name it was made with when the game's
  title changes in the library.
- Game details and the cloud (#120, #190): the details' «Informazioni» › «Sul cloud» reads the shared games list
  (`ensureGames`: the last read, or one running, or a new one when older than 5 minutes). Its Cloud row in
  «Salvataggi» says «Inviati …» from this device's last push of the game (`state.json`'s `pushed`), else from the
  newest of its files in the sync index (saves that only came down, or synced before the push times were kept).
  No row with `cloud.ssaves` off.
- Cloud interface (Trello #31, #190, `components/cloud`): the games only on Drive are in «Giochi su Google
  Drive» and in the library (E02: tiles in the computer's grid, «Solo su Google Drive» under the games elsewhere,
  the empty library's list), each with «Scarica». TV's shelves have no Drive tiles (no frame draws them): such a
  game the library keeps shows there as one whose file is missing (also as its family's tile, when it is the shown
  version and another one is on the device), one it does not keep not at all. A downloaded game joins the library
  and is not opened by itself. The games list is one read of Drive shared by the Library,
  the Cloud page, «Gestisci lo spazio» and the game's details, read again only with «Aggiorna», when older than
  5 minutes, or after another account or folder; a sync does not read it again (its saves-on-Drive flags wait
  for the next read). The saves' status line counts the games with saves in this device's index, not Drive's.
  G04 shows outside the game only (its answer writes the saves the core holds); a conflict
  met while a game starts waits in the queue and in the status card. G04 shows no picture of a version, by design (the Kit's
  SaveConflict «Nessuna immagine», frames a10-016/017/019): `CloudVersion.thumb` is always null and nothing reads it. What and when to sync are in Settings › Cloud «Cosa sincronizzare». A failed `cloud_launch_check` never blocks an open; it runs under G01, shown on the press
  (#188), is one Drive request with EmuDome's folder and the device known, never waits for a run holding the sync
  index, and gives up after 5 s (`LAUNCH_CHECK_LIMIT`): another device's marker missed then (or in a folder whose
  older layout is not adopted yet) is told once the game runs (`cloud://in-use`; a device still pushing is not told
  then: its saves come with the next open). The play time (#185) is every device's total once Drive's library lists were read (after
  the sync at start, or the Cloud page's games list); until then, and offline before the first read, this
  device's own; a device's list that cannot be read keeps its last known time. #195: the system notifications (step 2) are not run on a phone or a Windows install yet; Play Console must
  have the dataSync foreground service declared (App content › Foreground service permissions) before an upload
  with it; Linux shows none (a D-Bus notification would be the way); a Windows toast is answered only while the app
  runs, and a debug build shows it under PowerShell's name; Android may refuse to start the foreground service from
  the background: it is started as early as possible (#319: the open game's background push at `onPause`, before its
  flush is waited for; a push after exit when it starts, with the app in front; a quit that waits asks again), and a
  refusal is logged (`notification: the system refused the foreground service`) and the push goes on without it, the
  game staying pending in `sync/state.json` for the next start if the system ends the process. Not run on a phone yet
  (the A71's UAT); the pushes that no notice announces (the sync at start, the periodic push, «Sincronizza ora») have no
  service and are not held in the background. Not yet: the push's bar counts
  bytes only (no file count: the progress carries none), the library's rows show no push state, and a closing marker
  is written once the sync index is free (a sync at start holding it delays it). The wait in the starting scene
  checks again every 3 s and opens the game after 3 failed checks in a row (as a failed check before the open). The first run no longer signs in: its saves step's Google Drive row (a source of
  saves from another emulator) is «Prossimamente»; the sign-in is the Cloud page's. The folder question after a
  sign-in (`CloudFolderDialog`, App.vue; the same dialog for «Cambia cartella»), the Cloud
  page's folder row (`CloudFolderRow`, `CloudFolderRename`, in «Cosa sincronizzare») is not in the design's
  frames; not run on a phone or with a real Google account by the checks. The frames' device update date is not
  sent by the backend, and another device's name is the one it writes (the «Dispositivi» page). A save imported,
  restored or deleted with no game open is not put on the pending list: it goes up at the game's next open or close,
  or with «Sincronizza ora». The retry has no connectivity event: on the desktop (no network state) a connection
  coming back is found by its backoff, up to 5 min later. Reopening a game while its previous session's push after
  exit is still under way does not stop that push (only a run that leaves open games alone is stopped). A conflict
  copy that holds only a quick save's thumbnail or record is not listed. A conflict's other copy (every save file) is listed with
  the game's backups and restored from there; a copy of several files (a 3DS core's own) restores the files the
  conflict was about, each conflicted file being one entry's content.
- Android folders and files (Trello #47): not run on a device by the checks (a manual test on the S23). A 3DS game
  (Azahar, `need_fullpath`) is served to the core through libretro's VFS interface from the document's descriptor
  (#321), whether its path would open again or not; this is checked by tests on a fake provider and on the A71, not
  yet on a phone whose provider refuses the reopen (the S23). Through the VFS, all of Azahar's file I/O (its NAND /
  SD saves, system data, shader cache) goes through EmuDome's `vfs.rs`. Reads are unbuffered: one call per read,
  which costs only on Azahar's byte-by-byte reading of small text files. Azahar's cheats files and
  `sysdata/aes_keys.txt` are answered as missing, since its `IOFile::GetFd()` cannot use a frontend's handle; a
  proper fix belongs in the next Azahar patch. The path pickers of screen effect presets and BIOS files have no Android picker yet (exports have one since #314: `ACTION_CREATE_DOCUMENT`, written through a descriptor, not `write_atomic`'s rename); an image for a cover or the background has one (`emudome_platform::pick_image`). A tree game's details (L10) show its document's display name and its folder's name, never the URI,
  and the saves import pairs saves with ROMs by the document's name (the provider's, else the one
  its URI spells, `document_name_from_uri`). Single files picked with «Apri un file» or added with
  «Scegli dei file» keep their persisted permission for good (Android caps an app's persisted grants, 512 since
  Android 11): a library of hundreds of single files can reach the cap, and no screen yet removes a game added on
  its own (or gives its permission back). A folder Android refuses to the picker (`Download`, a volume's root) cannot
  be picked again once its permission is gone: E01 and the game's dialog say to move the games into a subfolder or
  choose the files, nothing moves them for the user. Two picked folders one inside the other (#468): a tree lists
  the same file under its own URI and document ids are the provider's own, so EmuDome does not know the trees nest
  (`library::scan::holds`): a game of the inner one is the folder's it was first found in (stable across scans),
  and removing that folder hides it until the next scan finds it in the other (the desktop's paths do not have this). The multi-file picker and `documentEntry` are not run on a
  device by the checks. A folder whose provider is still loading its listing (cloud folders, `EXTRA_LOADING`, #421)
  is asked again for up to 7 s per tree and scan (all its folders together); still loading, its games are kept as they were and the scan's summary says nothing
  about it (a folder just added shows no games until a later search), and the provider's change notification is
  not listened to.
- Key table (G12, #218): on a computer only (not on a touch screen, nor the phone's layout). F10 and the toolbar's tool
  show it (the quick menu has no entry); there is no controller shortcut to show or hide it, and with a controller the
  table lists its shortcuts only (the controller's own names come from the generic family, not the connected pad's, as
  G10 does). The × hides it for the game being played and the next start shows it again; `pad.keytable` off keeps it
  away from the start. Its place, size and collapsed state are kept on this device (`pad.ktplace`, not synced). It is a
  webview element, so it is never in a screenshot (the core's frame); not run on a device by the checks.
- Input display (#242): on a computer only, like the key table. F8 shows and hides it, its × hides it for the game being
  played, `pad.inputdisp` shows it at each start; it is hidden while the quick menu is open. It draws the buttons and
  sticks the core reads (the merged keyboard, controller and touch input), polled by Rust every 8 ms while it is on
  screen and sent at most every 33 ms, only on a change. Its place and size are kept on this device (`pad.idplace`,
  not synced). There is no controller combo to show it. It is a webview element, so it is never in a screenshot;
  not run on a device by the checks.
- What the interface's design draws and the backend does not give yet: a cheat's «Formato» only drives EmuDome's
  check of the code and its label (the cores take the code alone: mGBA reads the whole list as GameShark or as
  Action Replay after the first 8+8 code, whatever each cheat says); «Attività» has no line for a conflict's answer
  or a game file going up or down. A disconnected disk is told apart only where the folder's spelling names a volume (a drive
  letter, `/media`, `/run/media`, `/mnt`, `/Volumes`, an Android SD card's tree): a network share
  (`\\server\share`) reads as a folder out of reach.
- The design draws and the interface does not yet: the previews on the screen preset and effect cards
  (colour stand-ins; the computer's «Anteprima» panel shows the design package's example pictures, not the running
  shaders, and at a console level does not name a game that overrides it, a11-041); in-page search results on the desktop and TV in the page's blocks; the old page darkening under a
  page that comes in.
