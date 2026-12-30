// G12 «Tabella dei tasti»: whether the table is on screen and where it sits (App.vue creates one).
// It appears when a game starts, unless `pad.keytable` is off; F10 shows and hides it, and its
// × hides it for this game only (the next start reads the setting again). It is hidden while the
// quick menu is open. Its place, size and collapsed state are `pad.ktplace`, per device (never
// synced), written when a drag, a resize or the collapse ends, never while it moves. Desktop only:
// `enabled` is false on a touch screen and on the phone's layout.
import { useOverlayPanel } from '@/composables/useOverlayPanel'
import type { GameSession } from '@/components/game/useGameSession'

export function useKeyTable(session: GameSession, enabled: () => boolean) {
  return useOverlayPanel(session, enabled, {
    name: 'key table',
    showKey: 'pad.keytable',
    placeKey: 'pad.ktplace',
    defaultOn: true,
  })
}

export type KeyTable = ReturnType<typeof useKeyTable>
