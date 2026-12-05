// The sync's events, followed for the app's whole life (App.vue, Trello #31): the status, the
// transfers (G03 / G14), the conflicts (G04), a game opened while another device has it open (or
// closed it without its saves on Drive) without G05 first (`cloud://in-use`: at startup, «Open
// with»), and the pushes after a game closed (`cloud://push`, #195: CloudPushBars). Stopped on
// unmount. The games list read from Drive is forgotten when it is no longer the account's or the
// folder's (#190). The system notifications' words go to the backend at start and on a change of
// language (#195, noticeTexts.ts).
import { watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import codes from '@/generated/error-codes.json'
import { emu, type CloudInUseEvent } from '@/emu'
import { report, reportError } from '@/lib/errors'
import type { GameSession } from '@/components/game/useGameSession'
import { useListeners } from '@/composables/useListeners'
import {
  applyProgress,
  applyPush,
  applyStatus,
  askConflict,
  askInUse,
  cloud,
  forgetGames,
  gameTitle,
  inUseToAsk,
  loadStatus,
} from './cloudState'
import { noticeTexts } from './noticeTexts'

export function useCloudEvents(session: GameSession) {
  const listeners = useListeners()
  const { t, locale } = useI18n()

  /** The notifications' words, in the language shown now. */
  function sendNoticeTexts() {
    report(emu.cloud.noticeTexts(noticeTexts(t, codes)))
  }
  watch(locale, sendNoticeTexts)

  // Signed out, signed in again or another folder: the list was another Drive's. One string, so
  // the many status events with the same account and folder change nothing.
  watch(
    () => (cloud.status?.signedIn ? `in:${cloud.status.folder?.id ?? ''}` : 'out'),
    () => forgetGames(),
  )

  /**
   * G05 after the open: the game is paused under the quick menu while the question shows;
   * «Gioca comunque» plays on, «Annulla» closes it (its saves are written as on any close).
   */
  async function inUseOpened(e: CloudInUseEvent) {
    if (!inUseToAsk(e.id)) return
    const ask =
      e.inUse.kind === 'elsewhere'
        ? { kind: 'open' as const, device: e.inUse.name, at: e.inUse.since }
        : e.inUse.kind === 'notUploaded'
          ? { kind: 'notUploaded' as const, device: e.inUse.name, at: e.inUse.closed }
          : null
    // Free, here, or its saves going up there now (they come with the next open): nothing.
    if (!ask) return
    const open = () => session.game.value?.id === e.id
    const title = session.game.value?.title ?? gameTitle(e.id)
    try {
      if (open()) await session.setMenu(true)
    } catch (err) {
      reportError(err)
    }
    const answer = await askInUse({ id: e.id, title, ...ask, opened: true })
    if (!open()) return
    try {
      if (answer === 'play') await session.setMenu(false)
      else await session.close()
    } catch (err) {
      reportError(err)
    }
  }

  /** Subscribes, then reads the status (it may have changed before the listener). */
  async function listen() {
    await listeners.add(
      emu.cloud.onStatus(applyStatus),
      emu.cloud.onProgress(applyProgress),
      emu.cloud.onConflict(askConflict),
      emu.cloud.onInUse(e => void inUseOpened(e)),
      emu.cloud.onPush(e => applyPush(e)),
    )
    sendNoticeTexts()
    await loadStatus()
  }

  return { listen }
}
