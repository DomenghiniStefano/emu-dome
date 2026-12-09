# The saves model: automatic saves as a backup, the newest one resumed (#197)

## Why

A friend's Pokémon Emerald run soft-locked on the in-game save screen; he had quick-saved into slot 1 while stuck,
and the auto quick save had been written again when the game closed. Every state he had was the stuck one, so he
threw away two hours. An automatic save written ten minutes earlier would have saved the run.

Today the auto quick save (slot 0, `auto.state`) is written every `saves.autoq` (5 min), **and** on every close
(`saves.autoexit`, on by default), **and** when Android goes to the background; the game resumes from it
(`saves.resume` = always). One slot, overwritten by the close: no backup.

## The model (owner, 2026-12-09)

- **Automatic saves are EmuDome's.** Written only every `saves.autoq`, into a rotation of N files
  (`saves.autokeep`, new, default **3**): with 5 min, the last ~15 minutes are always there.
- **Closing writes no automatic save** unless the user turns `saves.autoexit` on (its default becomes **off**).
  Off: closing, quitting, the window's X, Android going to the background, Drive's «in use» answer and abandoning a
  hung game write the `.sav` only. On: they write one automatic save as today, into the rotation.
- **Slots 1…x are the user's.** «Salva rapido» writes the game's quick slot (slot 1 by default; the shortcuts that
  move it, #110, stay).
- **Opening a game** pulls from Drive only the files that differ (as today), then resumes **the newest save of all**,
  automatic or numbered, by its record's time. Another one is loaded from the saves page.
- **«Chiudere senza salvare?»** is asked only with `saves.autoexit` off and something unsaved. «Salva e chiudi»
  writes the **quick slot** (a user's save, so the next open resumes from it); «Chiudi senza salvare» writes the
  `.sav` only. With `saves.autoexit` on there is no question: the close saves.
- **Drive** syncs every automatic save; a periodic save rewrites one file, so one state goes up, as today. The push
  while playing (`cloud.speriod`) shows no notification.
- Android killed in the background with `saves.autoexit` off loses what was played since the last save: accepted
  (owner), it is what the switch is for.

## Approaches

- **A. Rotation over fixed files (chosen).** `auto.state` (today's file, no migration), `auto-2.state`,
  `auto-3.state`…, each with its thumbnail and record; a write goes into a missing one first, else the oldest by its
  record's time. One file changes per write: Drive cost unchanged.
- B. Shift (`auto.state` always the newest, the older renamed down): every write changes all N files, N states up to
  Drive every 5 min (60 MB for a DS game). Against #197's own goal.
- C. One automatic save on Drive, the history local only: the backups are missing on the other device.

## Decided details (Claude's calls, said to the owner)

- Raising `saves.autokeep` fills the new files at the next writes; lowering it leaves the files past N where they
  are (user data is never deleted by a setting), listed and loadable, no longer rotated.
- `cloud.squick` «Solo l'ultimo» keeps meaning the newest state of all, automatic ones included (its filter already
  picks the newest by time); `quick_stem` learns the `auto-N` names.
- `saves.resume`: «Riprendi sempre» and «Chiedi se riprendere» both mean the newest save; «Ricomincia dal salvataggio
  del gioco» unchanged.
- The saves page and the quick menu list the N automatic saves like slots (functional placeholder in the existing
  slot rows; the look is the owner's).
- `Stats::unsaved` is unchanged: set by play, cleared by the user's quick save or load; an automatic save does not
  clear it.

## Settings texts (for the owner's review; English in en.json the same)

- `saves.autoq` «Salvataggio automatico»: «EmuDome salva da solo mentre giochi, a questo intervallo. Non tocca i tuoi
  slot.»
- `saves.autokeep` (new) «Salvataggi automatici da tenere»: «Ogni nuovo salvataggio automatico prende il posto del
  più vecchio. Se resti bloccato, puoi tornare a uno di prima.» (slider 1–5, «copie»)
- `saves.autoexit` «Salvataggio automatico alla chiusura»: «Spento, chiudere il gioco non salva: gli automatici
  restano un backup e ti chiediamo se salvare. Acceso, la chiusura salva in un automatico.»
- `saves.resume` «All'avvio del gioco»: «Cosa fare quando apri un gioco che hai già giocato.» Options «Chiedi se
  riprendere», «Riprendi dall'ultimo salvataggio», «Ricomincia dal salvataggio del gioco».
- `cloud.squick` «Salvataggi rapidi»: «I tuoi salvataggi rapidi e quelli automatici. Quelli del Nintendo 3DS possono
  pesare oltre 100 MB.» Option «Solo il più recente».
- `cloud.speriod` «Mentre giochi»: «Carica i salvataggi del gioco aperto con questa frequenza, senza notifiche: se
  l'app si chiude all'improvviso perdi poco.»

## Out of scope

- A different look for the saves page (owner's design session).
- The `.sav` backups (`saves.backups`): unchanged.

## Left to the builder

- Where the rotation lives (`saves.rs` beside `AUTO_SLOT`), the slot numbering of the N automatic saves across the
  bridge, and the tests: a rotation write, the newest resumed across automatic and numbered slots, every exit path
  writing no automatic save with `saves.autoexit` off (rule 1: the `.sav` still written), the sync filter on `auto-N`.
- `docs/known-gaps.md`, CLAUDE.md's «Ending a game» and «Chiudere senza salvare?» paragraphs updated.
