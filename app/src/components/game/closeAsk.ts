// «Chiudere senza salvare?»: the quick menu's «Chiudi il gioco» asks first when the game moved
// since the user's last quick save or quick load (Rust's `Stats.unsaved`). «Salva e chiudi» closes
// writing the auto quick save (the numbered slots are the user's, written only by «Salva
// rapido»), «Chiudi senza salvare» closes leaving the auto quick save as it is, and the question
// says which auto quick save the next open resumes from. Pure: useGameEnding carries it out.
import type { ExitSave, SlotInfo, Stats } from '@/emu'

/** The answers of the question. */
export const CloseAnswer = {
  /** The close flow writing the auto quick save, `saves.autoexit` off included. */
  Save: 'save',
  /** The close flow leaving the auto quick save as it is, `saves.autoexit` on included; the
   * in-game save is written all the same. */
  Discard: 'discard',
  /** The game stays open, the quick menu too. */
  Cancel: 'cancel',
} as const
export type CloseAnswer = (typeof CloseAnswer)[keyof typeof CloseAnswer]

/** What Rust's close does about the auto quick save for an answer (`close_game`'s `exitSave`);
 * null for «Annulla», which does not close. */
export function exitSaveOf(answer: CloseAnswer): ExitSave | null {
  switch (answer) {
    case CloseAnswer.Save:
      return 'write'
    case CloseAnswer.Discard:
      return 'skip'
    case CloseAnswer.Cancel:
      return null
  }
}

/** Whether a close with `exit` writes the auto quick save, given `saves.autoexit` (G14 lists the
 * step; Rust's `ExitSave::writes_auto`). */
export function writesAutoSave(exit: ExitSave, autoexit: boolean): boolean {
  return exit === 'setting' ? autoexit : exit === 'write'
}

/** Where the next open resumes from if the game closes without saving: the auto quick save's
 * time (Unix ms), none (the game's own save is all there is), or not known (the slots could not
 * be read). */
export type ResumePoint = { at: number } | 'none' | 'unknown'

/** The resume point from the slots list (`slots` null: it could not be read); `autoSlot` is the
 * auto quick save's slot (`AUTO_SLOT`, passed in to keep this module free of the bridge). */
export function resumePoint(slots: SlotInfo[] | null, autoSlot: number): ResumePoint {
  if (slots === null) return 'unknown'
  const savedAt = slots.find(s => s.slot === autoSlot)?.savedAt ?? null
  return savedAt === null ? 'none' : { at: savedAt }
}

/**
 * Whether closing asks first: the game moved since the user's last quick save or load. Stats
 * that could not be read ask too: a question too many loses nothing, a missing one may.
 */
export function asksBeforeClose(stats: Stats | null): boolean {
  if (stats === null) return true
  return stats.running && stats.unsaved
}
