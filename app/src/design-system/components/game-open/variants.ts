// The game's opening and closing scenes (DS.md §4 «GameOpen e chiusura del gioco»): their states,
// the package's classes, which game-open.css draws and moves.
import closeFlow from '@/generated/close-flow.json'

/** The opening's states on `.ed-open`: none while the game starts (the whole scene composes),
 * `is-p0` … `is-p100` the quarters of the saves downloaded from Drive (G03), `is-ready` the dive
 * into the cover and on to the game. */
export const OpenState = {
  Start: 'start',
  P0: 'p0',
  P25: 'p25',
  P50: 'p50',
  P75: 'p75',
  P100: 'p100',
  Ready: 'ready',
} as const
export type OpenState = (typeof OpenState)[keyof typeof OpenState]

/** The closing's states on `.ed-close`, following the real steps: the automatic slot, the game's
 * own save (slow when it takes long), saved, failed. */
export const CloseState = {
  Step1: 'step1',
  Step2: 'step2',
  Slow: 'slow',
  Done: 'done',
  Error: 'error',
} as const
export type CloseState = (typeof CloseState)[keyof typeof CloseState]

/** `is-ready` never before 2.1 s from the scene's start (DS.md §4). */
export const READY_AFTER_MS = 2100
/** The dive (`ed-open-become`, `ed-open-splash`: 1150 ms). */
export const DIVE_MS = 1150
/** The closing's party (`is-done`), whole, from the moment the state is set: its last part is the
 * second ring's burst (`ed-close-burst` 1100 ms at 2850 ms; the cheer ends at 2600 + 1200, the
 * sparks at 2720 + 90 + 900). The scene leaves after it. One value with Rust, which holds «Saved»
 * as long before the app exits: read from the contract (`close-flow.json`, `SAVED_PARTY`), and
 * held against game-open.css by game-open.test.ts. */
export const CLOSE_DONE_MS: number = closeFlow.savedPartyMs

export const ED_LAUNCH = 'ed-launch ed-launch--domi'
export const ED_OPEN = 'ed-open'
export const ED_CLOSE = 'ed-close'
export const ED_STILL = 'is-still'
export const ED_LAUNCH_CONSOLE = 'ed-launch__console'
export const ED_LAUNCH_LED = 'ed-launch__led'
export const ED_LAUNCH_TITLE = 'ed-launch__title'
export const ED_LAUNCH_FOOT = 'ed-launch__foot'

export const stateClass = (state: OpenState | CloseState) =>
  state === OpenState.Start ? undefined : `is-${state}`

/** A picture as a CSS image (the pixels cut from it): `url("…")`. */
export const cssImage = (src?: string) => (src ? `url(${JSON.stringify(src)})` : undefined)
