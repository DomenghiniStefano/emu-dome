// «Chiudere senza salvare?» (#197): with `saves.autoexit` off the quick menu's «Chiudi il gioco»
// asks first when the game moved since the user's last quick save or quick load (Rust's
// `Stats.unsaved`). «Salva e chiudi» writes the game's quick slot (a save of the user's, so the
// next open resumes from it); «Chiudi senza salvare» writes no state, and the question says which
// save the next open resumes from: the newest there is. The automatic saves stay EmuDome's
// backup. With `saves.autoexit` on there is no question: the close saves. Pure: useGameEnding
// carries it out.
import { isAutoSlot, type ExitSave, type SlotInfo, type Stats } from '@/emu'

/** The answers of the question. */
export const CloseAnswer = {
  /** The close flow writing the game's quick slot. */
  Save: 'save',
  /** The close flow writing no state; the in-game save is written all the same. */
  Discard: 'discard',
  /** The game stays open, the quick menu too. */
  Cancel: 'cancel',
} as const
export type CloseAnswer = (typeof CloseAnswer)[keyof typeof CloseAnswer]

/** What Rust's close saves for an answer (`close_game`'s `exitSave`); null for «Annulla», which
 * does not close. */
export function exitSaveOf(answer: CloseAnswer): ExitSave | null {
  switch (answer) {
    case CloseAnswer.Save:
      return 'quickSlot'
    case CloseAnswer.Discard:
      return 'skip'
    case CloseAnswer.Cancel:
      return null
  }
}

/** The state a close with `exit` writes (G14 lists the step; Rust's `ExitSave`): an automatic save
 * as `saves.autoexit` says, unless Rust holds the game (`held`: the resume question still up, or
 * the opening scene, `SessionOptions::hold_until_shown`), the quick slot for «Salva e chiudi», else
 * none; `nothing`: not the in-game save either («Torna alla libreria» from the resume question). */
export function savedOnClose(
  exit: ExitSave,
  autoexit: boolean,
  held = false,
): 'auto' | 'quick' | 'nothing' | null {
  switch (exit) {
    case 'setting':
      return autoexit && !held ? 'auto' : null
    case 'quickSlot':
      return 'quick'
    case 'skip':
      return null
    case 'nothing':
      return 'nothing'
  }
}

/** Where the next open resumes from if the game closes without saving: the newest save's time
 * (Unix ms) and whether EmuDome made it, none (the game's own save is all there is), or not known
 * (the slots could not be read). */
export type ResumePoint = { at: number; auto: boolean } | 'none' | 'unknown'

/** The slot «Salva e chiudi» writes, and whether it already holds a save (it is replaced). */
export interface QuickSlot {
  slot: number
  taken: boolean
}

export function quickSlotOf(slots: SlotInfo[] | null, current: number | null): QuickSlot | null {
  if (slots === null || current === null) return null
  return { slot: current, taken: slots.some(s => s.slot === current && s.savedAt !== null) }
}

/** The resume point from the slots list, automatic and the user's (`slots` null: it could not be
 * read). */
export function resumePoint(slots: SlotInfo[] | null): ResumePoint {
  if (slots === null) return 'unknown'
  let newest: { at: number; auto: boolean } | null = null
  for (const s of slots)
    if (s.savedAt !== null && (newest === null || s.savedAt > newest.at))
      newest = { at: s.savedAt, auto: isAutoSlot(s.slot) }
  return newest ?? 'none'
}

/**
 * Whether closing asks first: `saves.autoexit` off and the game moved since the user's last quick
 * save or load. Stats that could not be read ask too: a question too many loses nothing, a missing
 * one may.
 */
export function asksBeforeClose(stats: Stats | null, autoexit: boolean): boolean {
  if (autoexit) return false
  if (stats === null) return true
  return stats.running && stats.unsaved
}
