// When «Riprendere da dove eri?» is asked (package SCHERMATE.md 04 «G01 · Riprendere da dove
// eri?»): only when the game starts without a choice of where to start and has a newest save, an
// automatic one or one of the user's slots. Pure.
import type { GameInfo } from '@/emu'

/**
 * How a game was started: a quick save's slot (V03 «Gioca da qui»), `newest` (the library's ▷ and
 * «Riprendi»), `play` (any other press of the user's that opens the game: «Gioca», a search
 * result), or `none`, no choice at all («Apri con», a file picked, the last game at startup, a game
 * opened from the search while another one runs).
 */
export type StartedBy = number | 'newest' | 'play' | 'none'

/**
 * Whether the question is asked: Rust's `resumable` (`saves.resume` = «Chiedi», a save to resume
 * from, no slot named), no choice made by the start itself, and a newest save to name: automatic
 * or one of the user's slots alike (the owner's choice over SCHERMATE's «un salvataggio
 * automatico»). «Riprendi» loads that newest save, whichever it is (ResumeDialog names which:
 * `resumeWhenAuto` / `resumeWhenLatest`).
 */
export function asksResume(
  game: Pick<GameInfo, 'resumable' | 'newestSave'>,
  by: StartedBy,
): boolean {
  return game.resumable && by === 'none' && game.newestSave !== null
}
