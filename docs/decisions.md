# Decisions

Summary of tooling, product and design decisions, with the reason behind each one.
The analysis and the roadmap are in the artifact linked from `CLAUDE.md`.

## Tooling

- Packages with pnpm, not npm: npm was only the scaffold's default. pnpm keeps one content-addressed
  store shared by every worktree (each worktree used to carry a full `node_modules` of its own), installs faster, and
  its strict `node_modules` fails on a dependency the code uses without declaring it. `packageManager` in
  `app/package.json` pins the version; `devEngines.packageManager` with `onFail: "error"` makes `npm install` refuse,
  so a second lockfile cannot appear by accident. The native packages (Tauri CLI, rolldown) come as prebuilt optional
  dependencies: no build script needs allowing.
- App identifier `it.domehub.emudome`, was `com.domenghini.emudome` (Trello #90): EmuDome is
  published under DomeHub (domehub.it, the DomeHub Google Play account, `docs/release.md`), and Google Play never
  lets a package name change once an app is published, so it changed before the first release. The desktop data
  folders are named after it: a newer build copies the old ones once and leaves them in place
  (`emudome_core::data_move`). On Android the new identifier is another app, whose data starts empty.

## Product

Answers to the ten questions of `docs/customization.md` section 12. The desk checks that followed are in
`docs/feasibility.md`.

- **Default face layout: positional** (RetroArch style, GBA A = right face button). Switchable per controller
  model, as already decided. On Nintendo-layout pads positional and label are the same thing, so the choice only
  matters for Xbox/PlayStation layouts.
- **NDS/3DS screens are composed by EmuDome (option B)**, so positions, sizes and layouts are ours to decide.
  **No fallback** to the cores' own layouts (the compositor is `emudome_core::screens`).
- **GB/GBC: full support**, a first-class console next to GBA, NDS and 3DS (mGBA runs them), with its own touch
  layouts (no L/R), core options and tests.
- **Sync: built in from the start, Google Drive**, so PC and phone can be used in parallel. Model taken from
  Rapportino (Google sign-in, `drive.file` scope only, a visible `EmuDome/` folder, resumable uploads, ask only
  when the two sides differ, never lose data), reimplemented in Rust; desktop sign-in uses the installed-app flow
  (loopback redirect + PKCE). What syncs:
  - always: in-game saves, save states, portable settings (never the machine-local ones), patches, and a
    **library index** (so the phone shows "on the PC, not on this device");
  - **games: optional, per game, as a setting** ("Upload to Drive" / "Download to this device"), with the Drive
    space shown before uploading. It must be explained well in the app. A game added by hand with the same
    identity picks up its saves automatically;
  - sync points: pull before launch, push after exit (and periodically while playing, `cloud.speriod`: off, or every 5 / 10 / 30 minutes; the
    «in use» marker also beats while playing); conflict = changed on both
    sides since the last sync → ask, showing date, device and play time, keep both; a non-blocking "in use on
    <device>" marker.
  - Later idea: PC → phone transfer over the local network (no Drive quota, good for large 3DS games).
  - Uploading the user's own games to the user's own Drive is not EmuDome distributing Nintendo files; the
    project rules in `CLAUDE.md` say so.
- **EmuDome's folder on Drive: named by the user, found anywhere** (as Rapportino's D71). Connecting Drive asks
  which folder to use: a folder of EmuDome already on Drive (another device's, wherever the user moved it), or a
  new one whose name EmuDome proposes («EmuDome»; trimmed, not empty). The Cloud section shows it with «Rinomina
  la cartella» (`PATCH {name}`) and «Apri in Google Drive». The folder is found by its `appProperties`
  (`emudomeRoot` = `1`) anywhere in Drive, so the user may also rename or move it on the Drive website or app.
  Inside it the folders are named for the user (#186): a console's name, then the game's title
  (`Game Boy Advance/Pokémon Emerald/`, `games/Game Boy Advance/Pokémon Emerald.gba`); a game's key is never in a
  name, only in the `appProperties` that find each folder, so these can be renamed or moved inside it too. The
  `settings/` and `library/` folders keep fixed names. The name is kept on the device (the sync index)
  only to make and show the folder: Drive is the truth, and the name is refreshed whenever the folder is found. A
  folder already on Drive keeps its name. The `EmuDome` folder older versions made in «My Drive» is tagged where
  it is and adopted, never moved nor copied. No extra OAuth scope: `drive.file` covers renaming a folder EmuDome
  made, and limits «pick a folder» to the folders EmuDome made on any device (no Google Picker).
- **Game identity: content, never the file name.** GBA/GB/GBC: hash of the file; 3DS: title ID and remaster
  version (`.3dsx` homebrew: hash of the file); NDS: hash of the used area, so that trimmed and untrimmed dumps of
  the same game match (`emudome_core::library::identity`). Different regions/revisions are different games (the
  library groups regional versions on one tile, each keeping its own identity and saves).
- **ROM hacks are a different game**: identity = the patched content, own saves; metadata keeps the link to the
  original so a save can be copied by hand. The patch file syncs, not the patched ROM.
- **Covers: user images, generated covers and icons from the ROM only. Never scraping.**
- **RetroAchievements: very low priority** (Phase 5 or later); no hardcore constraints in today's design.
- **Hardware rendering (`SET_HW_RENDER`): a spike right after Phase 0**, to learn early whether 3DS holds up on
  phones; full integration stays in Phase 3.
- **Touch skins: our own pack format with import/export from day one**; `.deltaskin` and RetroArch overlay
  importers in Phase 5. Built-in skins contain only our own art. Not built yet: today the touch controls have two
  built-in styles and no import or export.
- **Macros: always allowed** (a future hardcore mode would disable them).
- **No emulation core of our own.** The existing cores (mGBA, melonDS DS, Azahar) are mature; writing one
  would only make sense if they were poor, and testing it would cost too much.
- **Keyboard F11 = fullscreen**, the usual convention; no controller combo for it. Swap screens stays L3 + Y.
- **NDS/3DS lid: L3 + Select**, and also from the quick menu (Tools). Only melonDS DS has a lid; on 3DS it is
  shown disabled.
- **Reference Android phones: the Galaxy A71** as the minimum for GBA and NDS, **plus a powerful recent phone**
  for 3DS, model still to choose.
