// A game file's three Drive actions, one implementation for every place that offers them (the
// Cloud section's rows, the details' «Su Google Drive»): «Carica» sends the game file to Drive,
// «Scarica» brings it into this device's library, «Rimuovi da Google Drive» moves Drive's copy to its
// trash (the saves stay). One action per game at a time, wherever it was started (a second press
// is ignored, never queued); the games acting are kept here, not in a screen, so a row leaving
// and coming back still shows its file moving. Each answer is the game's row as the backend has
// it after the action (`applyGame`), and every end is said: a toast when it happened or was
// stopped by its X, the failure through `userAction`.
import type { MessageKey } from '@/i18n/typed'
import { reactive } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type CloudGame, type CloudProgress, type GameId } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import { transferShare, type GameAction } from './cloud'
import { applyGame, cloud, failCloud, userAction } from './cloudState'

/** The games with an action running, from the press to its answer. */
const acting = reactive(new Set<GameId>())

const RUN: Record<GameAction, (id: GameId) => Promise<CloudGame | null>> = {
  upload: id => emu.cloud.upload(id),
  download: id => emu.cloud.download(id),
  remove: id => emu.cloud.remove(id),
}

/** How an action that went through ended, from the row it answered: done, or stopped by its X
 * (a stopped file answers the row as it was). */
export type GameFileEnd = 'done' | 'stopped'

export function actionEnd(action: GameAction, after: CloudGame | null): GameFileEnd {
  if (action === 'upload') return after?.onDrive ? 'done' : 'stopped'
  if (action === 'download') return after?.here ? 'done' : 'stopped'
  return after?.onDrive ? 'stopped' : 'done'
}

const DONE: Record<GameAction, MessageKey> = {
  upload: 'cloud.games.uploaded',
  download: 'cloud.games.downloaded',
  remove: 'cloud.games.removed',
}
const STOPPED: Record<GameAction, MessageKey> = {
  upload: 'cloud.games.stopped.upload',
  download: 'cloud.games.stopped.download',
  remove: 'cloud.games.stopped.remove',
}

/** The game file of `id` going up or down: its progress, its share (null until known) and whether
 * its X can stop it. Null when none is moving. */
export function gameTransfer(
  id: GameId,
): { progress: CloudProgress; share: number | null; stoppable: boolean } | null {
  const progress = cloud.transfers[id]
  if (!progress) return null
  return { progress, share: transferShare(progress), stoppable: progress.cancellable }
}

export function useGameFileActions() {
  const { t } = useI18n()
  const toasts = useToasts()

  const busy = (id: GameId) => acting.has(id)

  async function act(id: GameId, title: string, action: GameAction) {
    if (acting.has(id)) return
    acting.add(id)
    try {
      const answer: { row: CloudGame | null } = { row: null }
      const done = await userAction(async () => {
        answer.row = await RUN[action](id)
        applyGame(id, answer.row)
      })
      if (done) {
        const end = actionEnd(action, answer.row)
        toasts.notify(t(end === 'done' ? DONE[action] : STOPPED[action], { title }))
      }
    } finally {
      acting.delete(id)
    }
  }

  /** The X: the game file stops going up or down (the action's own answer follows, and says it). */
  async function cancel(id: GameId) {
    try {
      await emu.cloud.cancel(id)
    } catch (e) {
      failCloud(e)
    }
  }

  return { busy, act, cancel }
}
