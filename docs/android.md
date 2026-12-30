# Android: documents, back button, system bars

How EmuDome behaves on Android where it differs from the desktop. Moved out of `CLAUDE.md` to keep the instruction
files under their size limit; read it before touching Android storage, input or the system bars, and keep it
current in the same commit.

- Android game folders and files (Trello #47, Storage Access Framework): «Aggiungi una cartella» is
  `ACTION_OPEN_DOCUMENT_TREE` and «Apri un file» `ACTION_OPEN_DOCUMENT` (every file offered: ROMs have no MIME type;
  Rust checks the extension, `unsupportedFormat`), both from `SystemBridge.kt` through an activity result, the read
  permission persisted. A folder is stored in `library.folders` as its tree URI (never a path; the desktop's paths
  unchanged), shown by its display name (`LibraryFolder.name`: the provider's, else the one kept in library.json's
  `folderNames` from an earlier read, else the last folder of the tree's document id, `document_tree_label`, #141),
  walked by the scan one `listTree` call per folder
  (`emudome_core::library::scan_with_documents`, games keyed by document URI + size + mtime), unreachable (E01) when
  it cannot be listed (permission given back, folder gone; `LibraryFolder.access`: `permissionLost` when the app no
  longer holds the tree's persisted permission, `SystemBridge.treePermitted`, as after an uninstall that kept the data,
  #138: E01 then says to pick it again, its picker opening on that folder (`library_choose_folder`'s `start`, the
  picker's `EXTRA_INITIAL_URI`), and picking the same folder keeps its entry and games; `blocked` when, besides, the
  folder is one Android 11+ refuses to the picker: `Download`, a volume's root, `Android/data` / `obb`,
  `emudome_platform::document_tree_blocked`: E01 says to move the games into a subfolder or choose the files), its
  persisted permission given back when removed; not
  watched (rescan at start / on demand). «Aggiungi giochi» offers a folder or files: «Scegli dei file»
  (`library_add_files`) is `SystemBridge.pickDocuments` (`ACTION_OPEN_DOCUMENT`, several at once, each permission
  persisted; files can be picked from `Download`), each game a library record with no folder (`GameRecord.folder`
  `None`), read again at every scan through `SystemBridge.documentEntry` (`ScanInput::documents`; unreadable: the game
  unavailable, its cache entry kept); the desktop's file dialog gives paths (`ScanInput::files`). A library game that
  cannot start asks why and offers the way back (`GameUnavailableDialog`, `unavailableReason`: blocked,
  permissionLost, unreachable, missing). A document that does not open says why (`SystemBridge.openDocument`'s
  negative codes: not found, permission denied, other, read from the exception's cause chain and from the
  `FileNotFoundException` a provider names only in an `IllegalArgumentException`'s message;
  `ContentError::Unreadable`'s `kind`, the `IoCause` of
  `romUnreadable`).
  A folder or file picked from a cloud provider's document provider (Google Drive's,
  `com.google.android.apps.docs.storage`) downloads the whole file before it opens it (#420): the library scan and
  the icon reads open with a deadline (`emudome_platform::open_content_within`, `SystemBridge.openDocumentWithin`:
  a `CancellationSignal` and a worker thread, `library::OPEN_DEADLINE`; a late descriptor is closed), a document that
  does not open in time counts as «not on this device yet» (`Skipped::unavailable`, L11's line of skipped files, its
  game and cache entry kept) and is tried again by the next scan; starting a game has no deadline. A folder the
  provider answers while it is still fetching its listing (`EXTRA_LOADING` on the cursor, `listTree`'s first string
  «loading», #421) is asked again after a pause, up to 7 s for all the folders of one tree in a scan (`library::list_when_ready`); still loading, its tree's games are kept as they were for that
  scan (`ScanOutcome::not_ready`), the folder not called unreachable and nothing said on screen; the save import (S06) waits the same way, then fails as a folder it cannot read. The same game in
  a cloud folder and a local one is kept at the local copy (`library::location_rank`). Every document is read through its descriptor (`ContentFile::reader`):
  Android 17 refuses `/proc/self/fd/<fd>` for some providers (Downloads, «Permission denied»), so identification,
  hashing, icons and the bytes a core gets come from the descriptor; a `need_fullpath` core (Azahar) gets the link's
  path, and its opens of that path come back to EmuDome through libretro's VFS interface (#321,
  `emudome_core::vfs`): the game is served from the descriptor, one handle with its own position per open, read
  with `pread` (`emudome_platform::read_at`), never reopened by path and never copied; a `need_fullpath` core that
  does not take the VFS gets the path only when it opens, else the open is refused (`documentNeedsPath`), named by
  the core's name (`details.files.core.<id>`, labels.ts). Logcat: `vfs: the core takes EmuDome's file functions`,
  `vfs: … served from its descriptor`, `vfs: the game … opened from its descriptor`. A file outside the library is titled by
  the document's display name (`game_file_title`), never its URI. An image (L12 «Immagine tua», the background
  image) is `ACTION_OPEN_DOCUMENT` with the PNG / JPEG / WebP types (`SystemBridge.pickImage`), opened once
  (`openOnce`, its permission not persisted) and read through its descriptor, at most 16 MiB
  (`emudome_platform::pick_image`, the desktop's file dialog behind the same call). Logcat: `android folder picked:`,
  `android file picked:`, `android image picked:`, `library scan: tree …`, `document … opened: … reopenable by path …`.
- Saving a file where the user chooses (Trello #314: `about.log`, the saves' «Esporta…»): `emudome_platform::pick_save_target`
  is `ACTION_CREATE_DOCUMENT` (`SystemBridge.pickCreate`, the suggested name and MIME type from the caller; the
  desktop's save dialog behind the same call, giving a path). The provider creates the document empty; the app may
  write it for the session only (the grant is not persisted). The bytes are read first by the caller (`app/src-tauri/src/export.rs`), then on Android
  `write_save_document` prepares them in a temporary file under `<cache>/export/` (`export::stage`, fsynced, always
  removed; a killed process's leftovers are cleared at the first write), `SystemBridge.writeDocument` copies that file
  into the document's descriptor opened `"wt"`, fsyncs it (a descriptor that cannot be synced, a pipe or proxy, logs
  `SyncFailedException` and is closed anyway: the close reports the provider's failure) and closes it. Any failure deletes the document
  (`DocumentsContract.deleteDocument`, also from Rust when the bridge could not be called), so no empty or half file stays
  where the user chose; the failure is `saveFileFailed` / `logExportFailed` with an `IoCause` from `writeDocument`'s
  codes (the `openDocument` ones: not found, permission denied, other), the path only in the log. A cancel is the
  desktop's: `Ok(None)`, no toast. The provider may rename the file (`application/octet-stream` keeps the suggested name; `about.log` asks `text/plain`, so
  it may be saved as `emudome.log.txt`); the toast names the file as the provider calls it. A process killed
  between the pick and the end of the copy leaves the empty or half document (nothing can run then). Logcat:
  `android save target created:`, `android save target written:`, `android save target removed:`.
- The saves' folder (`saves.savedir`, «Cartella dei salvataggi», #511) does not move on Android: a folder picked
  there is a document tree, and the cores take their save folder as a path (Azahar writes its NAND under it). The
  row is shown locked «Solo su questo computer», `saves_pick_folder` / `saves_move` refuse with
  `savesMoveUnavailable`, and the saves stay in the app's own data folder.
- Android's back button (Trello #14, `SystemBridge.kt` → `hotkeys::back_button`): in game with the quick menu
  closed it is the controller's menu button (`emu://menu`), anywhere else its B (`emu://nav` back). At the shell's
  root on the phone (#29) B goes to the section left last (the route's `trail`), then the Library, then leaves to the
  background (`leave_to_background` → `SystemBridge.moveToBack`, the app keeps running). Both events carry `system:
  true`, so the interface shows no focus ring for it and keeps the input in use as it was (#131).
- «Open with» and `adb shell am start` while the app already runs (Trello #318; the activity is `singleTask`, so the
  system calls `onNewIntent`): `SystemBridge.attach` adds a listener with `ComponentActivity.addOnNewIntentListener`
  (the generated `MainActivity` is not touched), which hands the intent's three strings (action, `game` extra, data URI)
  to Rust (`nativeNewIntent`). Rust reads them with the rule that reads the launch intent (`content::parse_launch_intent`:
  the `game` extra, else the document of an `ACTION_VIEW`; an intent with no game, the launcher's, is ignored), and
  sends the game as `emu://open-game` (`startup::game_arrived`; the payload is the document URI, never shown). The
  interface opens it as the startup game (`useGameLaunch.openArrivedGame`): with a game open the close question first
  (`requestClose`, «Annulla» drops the request), the newest of two arrivals wins; a failure is G02 as any open. The
  document's read permission is the one the intent granted the app; `SystemBridge.openDocument` keeps it across
  restarts when it is persistable. The desktop has no such event (a second instance is not handled). Logcat: `new
  intent: a game to open`, `new intent with no game: ignored`.
- The system notifications (#195, #390; `SyncNotifications.kt`, `emudome_platform::notify`): a failed push's «Riprova»
  and a notice of the notification centre open the app through the launcher's intent with extras of their own
  (`it.domehub.emudome.retryPush`; `it.domehub.emudome.notice` and `noticeAction`), read once (the extras are taken
  off) from the launch intent and from `onNewIntent` (`addOnNewIntentListener`, as above; that intent carries no
  game, so `SystemBridge` ignores it); an intent relaunched from Recents (`FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY`,
  the first intent of a process ended since) is not read again. Each PendingIntent has its own identifier (Android
  10+; not its data, which `SystemBridge` reads as a game) and a request code from the same key. A notice's press
  is kept in Rust until the interface takes it (`notifications_take_pressed`), so a tap that started the app is
  carried out once the bell's list is loaded. The picture is read at most 512 px on its longest side. A notice is asked by the interface when it arrives and `document.hasFocus()`
  is false: the activity's `onPause` takes the window's focus, and `WebView.onPause` does not stop JavaScript (Tauri
  never calls `pauseTimers`), so the event still reaches the page in the background. Logcat: `notification shown:
  notice <id>`, `notification: notice <id> pressed`.
- The start (`MainActivity.kt`): the window draws nothing until the WebView has painted the page (an
  `OnPreDrawListener` on the content returning false, then `WebView.postVisualStateCallback` once the page has
  loaded; 2.5 s at most, logcat `startup: the page did not paint …` past it), so the system splash (Android 12+:
  Domì asleep on the splash's ground, `values-v31/themes.xml`, `ic_splash`) or the graphite window (older) hands over
  to the page's first frame (index.html) with no empty WebView between them. As the system splash leaves, its icon
  rises 27.58 dp to where the page draws Domì (the page's stage sits above the window's centre by half the name's
  line); the page's static frame then fades into the app once it is ready (the first run's splash wakes him from
  there instead). Its icon is drawn for the phone upright: on its side the page's stage is 172 px and the hand-over
  moves him.
- Android's system bars (#131, `emudome_platform::set_immersive` → `SystemBridge.setImmersive`): shown in the shell,
  which is edge-to-edge (`enableEdgeToEdge`) and keeps inside the bars through the `safe-*` spacing tokens
  (`env(safe-area-inset-*)`, which the WebView reports); hidden (a swipe shows them for a moment) while a game is
  open, the quick menu and its editors included (a hook of `game_hooks`), and while C06 / C09 are open from Settings
  (`set_immersive` command, `composables/useImmersive.ts`), so the editors place things as a game is placed. Applied
  again each time the window gets the focus back.
- The bars' look follows the app, not the system's dark mode: `enableEdgeToEdge` with `SystemBarStyle.dark(TRANSPARENT)`
  for both bars (no scrim, no contrast scrim on the 3-button navigation, light icons from the start for the splash's
  graphite), then the page says which icons its ground needs (`emudome_platform::set_light_bars` →
  `SystemBridge.setLightBars`, the `set_light_bars` command): light icons while the startup splash is shown, then
  dark icons for Chiaro and light ones for Scuro / Nero, sent again when the theme changes (`lib/theme.ts`, the rule
  in `lib/systemBars.ts`). Android 11+ through `WindowInsetsController.setSystemBarsAppearance`, before it the decor
  view's light-bar flags.
- No long-press buzz: `NativeSurface.attach` turns the WebView's own haptics off (`isHapticFeedbackEnabled = false`,
  not long-clickable) and the touch layer cancels `contextmenu` (`TouchLayer.vue`), so a held touch control does not
  buzz about a second in as Chromium's long press. A touch control's press vibration (`touch.thapt`) goes through the
  Vibrator service (`SystemBridge.vibrate`), not View haptics, and is unaffected; the page still gets `contextmenu`
  from a long press elsewhere.
- The screen's orientation (#313, `video.orient`, phone only: `emudome_platform::set_orientation` →
  `SystemBridge.setRequestedOrientation`): while a game is open it is locked to the game's setting (portrait or
  landscape, each following the sensor both ways up; `auto` leaves the system's choice), a hook of `game_hooks` reading
  the settings session, followed when the setting changes mid-game (`window::settings_changed`), and given back to the
  system (`UNSPECIFIED`) when the game closes. The shell outside a game is never locked.

## Backup and device transfer

Android's Auto Backup (to the user's Google account) and device-to-device transfer copy the app's data folder, which
holds the saves, settings and library. What describes one device only is left out
(`gen/android/app/src/main/res/xml/data_extraction_rules.xml` for Android 12+, `backup_rules.xml` before it, both named
by the app's manifest; keep their lists the same):

- `sync/`: the sync's device id, its index (the base of the conflict decision) and state. Restored on a second phone,
  both would be one device to the «in use» markers, the conflict folders and the library lists. With no index a restored
  device asks about every save that differs from Drive's, and overwrites none;
- `local-settings/`: the per-device settings;
- `library/held-trees.json`: folder permissions held on this device;
- the preferences `emudome-cloud` (a Google grant was given) and `emudome-notifications` (the permission was asked).

A new per-device file or folder in the app data is added to both files. No script checks it, and no backup or transfer
has been run on a device.
