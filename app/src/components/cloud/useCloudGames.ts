// The Cloud section's games (#190): the shared list (cloudState.ts, one read of Drive for every
// screen: the last one while fresh, else read when the section opens; again with «Aggiorna» or
// when it was forgotten, another folder), and the rows' three actions. «Carica» sends the game
// file to Drive, «Scarica» brings it into this device's library, «Rimuovi da Drive» moves Drive's
// copy to its trash (the saves stay). One action per game at a time (a second press is ignored,
// never queued; the row's button turns meanwhile, and its X stops a file going up or down:
// `cancel`). Each answer is the game's row as the backend has it after the action, made without
// reading Drive again, so the button stops turning as soon as the action ended or was stopped
// (#187). Each attempt says how it ended, a failure the same as the last one included
// (`userAction`); a stopped transfer answers the row as it was: no toast.
import { computed, onMounted, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { emu, type CloudGame, type GameId } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import type { GameAction } from './cloud'
import { applyGame, cloud, ensureGames, failCloud, loadGames, userAction } from './cloudState'

const DONE: Record<GameAction, string> = {
  upload: 'cloud.games.uploaded',
  download: 'cloud.games.downloaded',
  remove: 'cloud.games.removed',
}

/** Whether the answer says the action happened (a stopped one answers the row unchanged). */
function happened(action: GameAction, before: CloudGame, after: CloudGame | null): boolean {
  if (action === 'upload') return (after?.onDrive ?? false) && !before.onDrive
  if (action === 'download') return (after?.here ?? false) && !before.here
  return !(after?.onDrive ?? false)
}

const RUN: Record<GameAction, (id: GameId) => Promise<CloudGame | null>> = {
  upload: id => emu.cloud.upload(id),
  download: id => emu.cloud.download(id),
  remove: id => emu.cloud.remove(id),
}

export function useCloudGames() {
  const { t } = useI18n()
  const toasts = useToasts()
  /** The games with an action running. */
  const busy = reactive(new Set<GameId>())

  async function open() {
    try {
      await ensureGames()
    } catch (e) {
      failCloud(e)
    }
  }
  onMounted(open)
  // The list forgotten while the section is open (another folder chosen): read the new one.
  const forgotten = computed(() => (cloud.status?.signedIn ?? false) && !cloud.gamesLoaded)
  watch(forgotten, gone => {
    if (gone && !cloud.gamesLoading && cloud.gamesError === null) void open()
  })

  async function act(g: CloudGame, action: GameAction) {
    if (busy.has(g.id)) return
    busy.add(g.id)
    try {
      const answer: { row: CloudGame | null } = { row: g }
      const done = await userAction(async () => {
        answer.row = await RUN[action](g.id)
        applyGame(g.id, answer.row)
      })
      if (done && happened(action, g, answer.row)) {
        toasts.notify(t(DONE[action], { title: g.title }))
      }
    } finally {
      busy.delete(g.id)
    }
  }

  /** The row's X: its game file stops going up or down (the action's own answer follows). */
  async function cancel(g: CloudGame) {
    try {
      await emu.cloud.cancel(g.id)
    } catch (e) {
      failCloud(e)
    }
  }

  /** «Aggiorna», and «Riprova» after a first read failed: the user asked, so a failure is told
   * again. */
  const refresh = () => void userAction(loadGames)

  return { busy, act, cancel, refresh }
}
