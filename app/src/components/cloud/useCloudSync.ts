// What the status line does (Trello #31): «Sincronizza ora» (every game's saves both ways, the
// settings, the library list, the space), its X (`cancel`: a sync or a game file stops before its
// next file or chunk, nothing left half copied; the command that started it then answers as
// usual), and «Scegli la versione di …», which reads the game's two versions again and asks G04
// (CloudConflictDialog). «Sincronizza ora» turns while it runs (`syncing`); a second press is
// ignored, and every attempt says how it ended: synced, stopped by the X, or its failure.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type GameId } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import { applyStatus, askConflict, failCloud, userAction } from './cloudState'

/** The X was pressed on a sync since it started (a stopped sync answers like one that ended:
 * the backend says nothing more). Shared: the X and the button may be in different screens. */
let stopAsked = false

/** The X of a sync was pressed: the sync running says «stopped» when it answers. */
export function stopAsk() {
  stopAsked = true
}

/** Runs a sync the user started (`run`) and says how it ended: `done` when it went through,
 * «stopped» when its X was pressed meanwhile; a failure is told by `userAction`. */
export async function saySync(
  run: () => Promise<unknown>,
  say: (end: 'done' | 'stopped') => void,
): Promise<void> {
  stopAsked = false
  if (await userAction(run)) say(stopAsked ? 'stopped' : 'done')
  stopAsked = false
}

export function useCloudSync() {
  const { t } = useI18n()
  const toasts = useToasts()
  /** «Sincronizza ora» is running. */
  const syncing = ref(false)

  async function syncNow() {
    if (syncing.value) return
    syncing.value = true
    try {
      await saySync(
        async () => applyStatus(await emu.cloud.syncNow()),
        end => toasts.notify(t(`cloud.sync.${end}`)),
      )
    } finally {
      syncing.value = false
    }
  }

  async function cancel(target: GameId | null) {
    // Null: a sync, stopped whole (`cancelTarget`); a game file's X answers through its action.
    if (target === null) stopAsk()
    try {
      // False: it ended meanwhile; its own answer and `done` progress follow.
      await emu.cloud.cancel(target)
    } catch (e) {
      failCloud(e)
    }
  }

  /** The game whose «Scegli la versione» is being read from Drive (its link turns). */
  const choosingId = ref<GameId | null>(null)

  async function choose(id: GameId) {
    if (choosingId.value !== null) return
    choosingId.value = id
    try {
      const c = await emu.cloud.conflict(id)
      // Null: already resolved (on another device, or by a sync meanwhile); the status follows.
      if (c) askConflict(c)
    } catch (e) {
      failCloud(e)
    } finally {
      choosingId.value = null
    }
  }

  return { syncing, choosingId, syncNow, cancel, choose }
}
