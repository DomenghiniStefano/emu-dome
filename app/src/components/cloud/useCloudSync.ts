// What the status line does (Trello #31): «Sincronizza ora» (every game's saves both ways, the
// settings, the library list, the space), its X (`cancel`: a sync or a game file stops before its
// next file or chunk, nothing left half copied; the command that started it then answers as
// usual), and «Scegli la versione di …», which reads the game's two versions again and asks G04
// (CloudConflictDialog). «Sincronizza ora» turns while it runs (`syncing`); a second press is
// ignored, and every attempt says how it ended.
import { ref } from 'vue'
import { emu, type GameId } from '@/emu'
import { applyStatus, askConflict, failCloud, userAction } from './cloudState'

export function useCloudSync() {
  /** «Sincronizza ora» is running. */
  const syncing = ref(false)

  async function syncNow() {
    if (syncing.value) return
    syncing.value = true
    try {
      await userAction(async () => applyStatus(await emu.cloud.syncNow()))
    } finally {
      syncing.value = false
    }
  }

  async function cancel(target: GameId | null) {
    try {
      // False: it ended meanwhile; its own answer and `done` progress follow.
      await emu.cloud.cancel(target)
    } catch (e) {
      failCloud(e)
    }
  }

  async function choose(id: GameId) {
    try {
      const c = await emu.cloud.conflict(id)
      // Null: already resolved (on another device, or by a sync meanwhile); the status follows.
      if (c) askConflict(c)
    } catch (e) {
      failCloud(e)
    }
  }

  return { syncing, syncNow, cancel, choose }
}
