// Which state the opening and closing scenes draw (package DS.md §4 «GameOpen e chiusura del
// gioco»), from what the game flow is told. Pure: GameFlowOverlays.vue feeds it.
import type { ClosingPhase } from '@/emu'
import { CloseState, OpenState } from '@/design-system/components/game-open'

const QUARTERS = [OpenState.P0, OpenState.P25, OpenState.P50, OpenState.P75, OpenState.P100]

/** G03: the quarters of the saves downloaded (`share` 0–100 of the pull's bytes, rounded down);
 * none known yet (the pull still checking Drive): `is-p0`. */
export function openStateOf(share: number | null): OpenState {
  if (share === null) return OpenState.P0
  return QUARTERS[Math.min(4, Math.max(0, Math.floor(share / 25)))] ?? OpenState.P0
}

/** A close flow phase while the close runs (`closed` ends it). */
export type CloseStep = Exclude<ClosingPhase, 'closed'>

/**
 * G14 from the close flow's phase (`emu://closing`; null before the first one). Rust tells
 * «saving» for every write at once, not which one runs: with a slot to write (the automatic one,
 * or the quick slot of «Salva e chiudi») the scene stays on `is-step1`, else on `is-step2` (the
 * game's own save only). Slow and failed are the questions' states, `saved` the party.
 */
export function closeStateOf(phase: CloseStep | null, slot: boolean): CloseState {
  switch (phase) {
    case 'timeout':
      return CloseState.Slow
    case 'failed':
      return CloseState.Error
    case 'saved':
      return CloseState.Done
    case 'saving':
    case null:
      return slot ? CloseState.Step1 : CloseState.Step2
  }
}
