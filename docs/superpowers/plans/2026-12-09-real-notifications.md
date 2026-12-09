# Real notifications (#386, part 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The bell's notification centre and the arriving banners work like a messaging app, as the approved
mockup A shows (https://claude.ai/artifact/KbCuATsMHqWDN2NoBhRwuG, artboards «A · computer», «A · telefono»,
«A · notifica in arrivo, computer / telefono», «A · in gioco»).

**Architecture:** Rust records notices as codes and values (backend on this branch, #386 WIP commits); the
interface turns each into a row (cover, type icon, title, game, text, action) through pure functions in
`components/notifications/notifications.ts`, groups them in «Da fare» / Oggi / Ieri / Prima, and shows a newly
arrived one as a banner. Actions reuse what exists (cloud push again, G04, the update offer, shell jumps).

**Tech Stack:** Rust (emudome-core notifications.rs, app/src-tauri), Vue 3, Reka primitives of the design system,
vue-i18n, Vitest.

**Spec:** the card #386 description (https://trello.com/c/28vWkMaf) and the mockup above; the card's comment of
2026-12-07 lists what the backend already does.

## Global Constraints

- Texts only in `en.json` / `it.json`, the mockup's Italian words; every component on design-system tokens and
  primitives (`scripts/scan-conventions.mjs` green); controller-navigable (`useNavScope`); no emoji.
- «Da fare» = notices of an open matter (`savesNotUploaded`, `savesConflict`, `problem`) and `updateReady`; they
  leave only when settled (Rust `resolve`) or the user removes them.
- Banners: computer top right, phone top, ~6 s with a bar, paused while pointed, ×, at most 2 shown + «+N nel
  centro notifiche»; in game one line, no actions, 3 s. Not for notices present at start.
- Controller connected: a toast only (already so in the backend).
- Part 2 (system notifications) is out of scope.

## Review Focus

- A notice of a game no longer in the library (no cover): the row shows the type tile, never a broken image.
- Many notices at once (a scan finding games while a push fails): at most 2 banners + «+N».
- A banner whose notice is removed or settled meanwhile goes away.
- The list read at start (old notices) never raises banners.
- Phone swipe-to-delete never fires on a vertical scroll.

---

### Task 1: Backend finished
- [ ] contracts blessed (core + app), clippy, `cargo test -p emudome-core notifications` and `-p emudome` green;
      a test for `PlayedElsewhere` from the devices' lists if missing. Commit squashing the two `wip`.

### Task 2: Rows, sections, filters (pure)
**Files:** `app/src/components/notifications/notifications.ts` (+ `.test.ts`)
- `noticeView(n, t)` → `{ title, game: string | null, text, icon, tone, action: NoticeAction | null }` for every
  kind; `NoticeAction` = `retryPush | chooseConflict | update | showLibrary | readNews | audioSettings |
  videoSettings | controllerSettings`.
- `isToDo(n)`, `sections(list, now)` → `[{ key: 'todo'|'today'|'yesterday'|'earlier', rows }]` (empty ones out),
  `filterNotices(list, 'all'|'todo'|'unread')`, counts per filter.
- Tests per kind and the day boundaries in Europe/Rome and in another TZ.

### Task 3: Actions and removal
**Files:** `useNoticeRows.ts`, `useNotifications.ts`, `emu.ts` (`notificationsRemove`, `notificationsClearRead`)
- each `NoticeAction` carried out with what exists (cloud push again, the G04 queue, the update offer, jumps);
  `remove(ids)`, `clearRead()`; a failed call reaches the user (rule 6).

### Task 4: The list (panel and phone page)
**Files:** `NoticeRow.vue` (cover + type icon, colour smear from the cover, unread dot, action button, ×),
`NoticeList.vue` (filters Tutte / Da fare / Non lette, sections, «Elimina le lette»), `NotificationBell.vue`,
`NotificationsPage.vue` (swipe left to delete); Kit page entries.

### Task 5: Arriving banners
**Files:** `NoticeBanners.vue`, `useNoticeBanners.ts` (+ test: new ids only, 2 + «+N», timer pause, settled ones
leave), mounted in `App.vue`; in game the one-line variant.

### Task 6: Texts, docs, checks
- i18n both files; CLAUDE.md X03 and «Current state», known-gaps; `check.ps1 --fast`; card comment.
