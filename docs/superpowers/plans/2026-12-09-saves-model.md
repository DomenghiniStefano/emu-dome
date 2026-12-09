# The saves model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatic saves become a rotating backup written only by EmuDome, closing writes none unless
`saves.autoexit` is on, and a game resumes from its newest save of all.

**Architecture:** The rotation, the saved time and «newest» live in `emudome-core` (`saves.rs`, `core.rs`
`GameFiles`); the session writes and resumes through them; the interface asks Rust which slots are automatic
(a generated fixture) instead of comparing with `AUTO_SLOT`.

**Tech Stack:** Rust (emudome-core, emudome-sync, app/src-tauri), Vue 3 + TypeScript, vue-i18n, ts-rs contract.

**Spec:** `docs/superpowers/specs/2026-12-09-saves-model-design.md`

## Global Constraints

- Automatic slot ids: `0` (`auto.state`, today's file) and `100 + k` for member k = 2..=5 (`auto-k.state`, with
  `auto-k.png` / `auto-k.json`). `AUTO_KEEP_MAX = 5`.
- New setting `saves.autokeep`: slider 1–5 step 1, default 3, levels as `saves.autoq` (ALL), unit «copie».
- `saves.autoexit` default **false**.
- The saved time is `SlotMeta.saved_at_ms: Option<u64>` (serde default None, Unix ms), written with every state;
  a slot's time = that, else the state file's mtime.
- Rule 1: every exit path still writes the `.sav`; nothing is deleted by lowering `saves.autokeep`.
- Rule 5: the interface never types the automatic ids: it reads `app/src/generated/save-slots.json`.
- Texts exactly as the spec's «Settings texts», English equivalents in en.json, `qm.*` labels say «Automatico».
- Never `#NNN` in code for a card that does not exist; this is #197.

## Review Focus

- A save pulled from Drive (mtime = download time) must not count as newest over a later local one: the time comes
  from `saved_at_ms` (Task 1 test `newest_uses_the_recorded_time_not_the_mtime`).
- Old saves with no `saved_at_ms` (every save made before this change) fall back to mtime and still resume
  (Task 1 test `a_record_without_a_time_falls_back_to_the_mtime`).
- `saves.autokeep` lowered from 5 to 2: `auto-3..5` stay on disk and listed, the rotation writes only members 1–2
  (Task 1 test `lowering_keep_leaves_the_extra_files`).
- `cloud.squick` = last with automatic rotation files: the newest `auto-k` is kept, the others filtered (Task 4
  test in sync.rs).
- Android background flush with `saves.autoexit` off writes the `.sav` and no automatic save (Task 2 test
  `a_flush_writes_no_automatic_save_with_autoexit_off`).

---

### Task 1: Rotation, saved time and newest in the core

**Files:**
- Modify: `crates/emudome-core/src/session.rs` (`AUTO_SLOT` doc; add `AUTO_SLOTS`, `AUTO_KEEP_MAX`, `is_auto`)
- Modify: `crates/emudome-core/src/core.rs` (`GameFiles::slot`)
- Modify: `crates/emudome-core/src/saves.rs` (`SlotMeta`, new fns, `game_saves` lists every automatic slot)
- Modify: `crates/emudome-core/src/storage.rs` (`parse_slot` reads `auto-k.state`; user slots only 1..=100)
- Modify: `crates/emudome-core/src/session.rs` `slot_infos` (lists the 5 automatic ids, then 1..=count)

**Interfaces (Produces):**
- `pub const AUTO_SLOTS: [u8; 5] = [0, 102, 103, 104, 105];` `pub const AUTO_KEEP_MAX: u8 = 5;`
  `pub fn is_auto(slot: u8) -> bool` (re-exported from the crate root beside `AUTO_SLOT`)
- `saves::saved_at(files: &GameFiles, slot: u8) -> Option<u64>` (Unix ms)
- `saves::next_auto_slot(files: &GameFiles, keep: u8) -> u8`: the first of `AUTO_SLOTS[..keep]` with no state,
  else the oldest of them by `saved_at`
- `saves::newest_slot(files: &GameFiles, user_slots: u8) -> Option<u8>`: newest by `saved_at` among all
  `AUTO_SLOTS` and `1..=user_slots` that have a state
- `SlotMeta { core, core_version, app_version, saved_at_ms: Option<u64> }`

- [ ] Step 1: tests in saves.rs: `rotation_fills_missing_members_first` (keep 3, empty → 0, then 102, then 103),
  `rotation_overwrites_the_oldest` (three members with times 10, 30, 20 → 0), `lowering_keep_leaves_the_extra_files`
  (keep 2 with 103 present → returns 0 or 102, 103 untouched and still in `game_saves`),
  `newest_uses_the_recorded_time_not_the_mtime` (slot1 meta 100 / mtime now, auto meta 200 → 0),
  `a_record_without_a_time_falls_back_to_the_mtime`; in core.rs `GameFiles::slot(103)` = `auto-3.state`; in
  storage.rs `parse_slot("auto-3.state") == Some(103)`, `parse_slot("auto-1.state") == None`,
  `parse_slot("slot102.state") == None`.
- [ ] Step 2: run `cargo test -p emudome-core saves:: storage:: core::` — FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run again — PASS; `cargo clippy -p emudome-core --all-targets -- -D warnings`.
- [ ] Step 5: commit `feat(saves): rotating automatic saves and the newest save`.

### Task 2: The session writes the rotation and resumes the newest

**Files:**
- Modify: `crates/emudome-core/src/session.rs` (`SessionOptions`: `autosave_keep: u8`, `resume_auto` →
  `resume_newest`; `ExitSave::Write` → `ExitSave::QuickSlot`: «Salva e chiudi» writes the game's quick slot)
- Modify: `crates/emudome-core/src/session/emu_loop.rs` (periodic save into `next_auto_slot`; exit writes: the
  automatic save into `next_auto_slot` only when `ExitSave::Setting` and autoexit, the quick slot when
  `QuickSlot`; the loop keeps `quick_slot: u8` from start and `SetQuickSlot`; resume loads `newest_slot`; every
  record written with `saved_at_ms`)
- Modify: `crates/emudome-core/src/session/io.rs` (record with the time for async saves)
- Modify: `crates/emudome-core/src/settings/catalog.rs` (`saves.autokeep`, `saves.autoexit` default false),
  `settings/keys.rs` (`SAVES_AUTOKEEP`)
- Modify: `app/src-tauri/src/settings.rs`, `app/src-tauri/src/game.rs` (`GameInfo.resumable: bool` →
  `resume_slot: Option<u8>`: the newest when `saves.resume` = ask; `autosave_on_exit` stays)

- [ ] Step 1: tests in emu_loop.rs: `periodic_saves_rotate_over_keep_members`,
  `a_close_writes_no_automatic_save_with_autoexit_off` (`.sav` written, no `auto*` changed),
  `a_flush_writes_no_automatic_save_with_autoexit_off`, `a_close_with_autoexit_on_writes_one_member`,
  `save_and_close_writes_the_quick_slot` (quick slot 4 → `slot4.state` written, autos untouched),
  `resume_loads_the_newest_of_all` (slot2 newer than auto → StateLoaded { slot: 2 }); existing tests updated to
  the new names and default.
- [ ] Step 2: `cargo test -p emudome-core session` — FAIL.
- [ ] Step 3: implement; `EMUDOME_BLESS=1 cargo test -p emudome-core contract` and `-p emudome contract`.
- [ ] Step 4: `cargo test -p emudome-core`, `cargo test -p emudome`, clippy — PASS.
- [ ] Step 5: commit `feat(session): automatic saves only periodic, resume the newest`.

### Task 3: Interface

**Files:**
- Modify: `crates/emudome-core/src/contract.rs` (fixture `save-slots.json`: `{ "auto": AUTO_SLOTS }`)
- Modify: `app/src/emu.ts` (drop the typed `AUTO_SLOT`; `isAutoSlot(slot)` from the fixture)
- Modify: every `AUTO_SLOT` user listed by `grep -rn AUTO_SLOT app/src` (labels: automatic slots named
  «Automatico» with their time; the resume question loads `info.resumeSlot`; `useGameEnding` asks
  «Chiudere senza salvare?» only when `!info.autosaveOnExit`; its «Salva e chiudi» passes `quickSlot`; `closeAsk`
  `resumePoint` names the newest save; `libraryView.resumeSource` says «automatico» for any automatic slot)
- Modify: `app/src/i18n/en.json`, `it.json` (spec texts; `saves.autokeep`; resume option «Riprendi dall'ultimo
  salvataggio»; squick «Solo il più recente»; speriod «senza notifiche»; the close dialog's lines)

- [ ] Step 1: Vitest: `closeAsk.test.ts` (resume point = newest of the list; `exitSaveOf` save → `quickSlot`),
  `slots.test.ts` (an id from the fixture labelled automatic), `libraryView.test.ts` (slot 103 → fromAuto).
- [ ] Step 2: `pnpm test` on those files — FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `node scripts/scan-conventions.mjs` — PASS.
- [ ] Step 5: commit `feat(saves): the interface of the new saves model`.

### Task 4: Sync and docs

**Files:**
- Modify: `crates/emudome-sync/src/sync.rs` (`quick_stem` accepts `auto-k`)
- Verify: `crates/emudome-sync/src/notices.rs` (the periodic push while playing raises nothing; a test if none)
- Modify: CLAUDE.md («Ending a game», «Chiudere senza salvare?», `saves.autoexit` mentions), `docs/known-gaps.md`

- [ ] Step 1: test `squick_last_keeps_the_newest_rotation_member` (auto, auto-2, auto-3 with different times →
  only the newest stem kept); test that `PushKind` has no periodic notice (or the periodic push is not fed in).
- [ ] Step 2: FAIL; Step 3: implement; Step 4: `cargo test -p emudome-sync` PASS.
- [ ] Step 5: commit; then `./scripts/check.ps1 --fast` on the branch.
