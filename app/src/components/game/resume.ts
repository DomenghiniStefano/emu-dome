// When «Riprendere da dove eri?» is asked (package SCHERMATE.md 04 «G01 · Riprendere da dove
// eri?»): only when the game starts without a choice of where to start. Pure.

/**
 * How a game was started: a quick save's slot (V03 «Gioca da qui»), `newest` (the library's ▷ and
 * «Riprendi»), `play` (any other press of the user's that opens the game: «Gioca», a search
 * result), or `none`, no choice at all («Apri con», a file picked, the last game at startup, a game
 * opened from the search while another one runs).
 */
export type StartedBy = number | 'newest' | 'play' | 'none'

/**
 * Whether the question is asked: Rust's `resumable` (`saves.resume` = «Chiedi» and the game has a
 * save to resume from, no slot named) and no choice made by the start itself.
 */
export function asksResume(resumable: boolean, by: StartedBy): boolean {
  return resumable && by === 'none'
}
