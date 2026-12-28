// Which state the opening and closing scenes draw (package DS.md §4 «GameOpen e chiusura del
// gioco»), from what the game flow is told. Pure: GameFlowOverlays.vue feeds it.
import { OpenState } from '@/design-system/components/game-open'

const QUARTERS = [OpenState.P0, OpenState.P25, OpenState.P50, OpenState.P75, OpenState.P100]

/** G03: the quarters of the saves downloaded (`share` 0–100 of the pull's bytes, rounded down);
 * none known yet (the pull still checking Drive): `is-p0`. */
export function openStateOf(share: number | null): OpenState {
  if (share === null) return OpenState.P0
  return QUARTERS[Math.min(4, Math.max(0, Math.floor(share / 25)))] ?? OpenState.P0
}
