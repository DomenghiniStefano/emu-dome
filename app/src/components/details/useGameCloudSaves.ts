// The game details' Cloud row (#190): one game's saves as this device knows them
// (`cloud_game_saves`, local files only: opening the tab never calls Drive), read when the tab
// opens, for another game, and again whenever the sync's status changes (`cloud://status`: a push
// after a game, a sync, a sign-in or out, a conflict found or answered) or a transfer ends.
// Its actions: «Sincronizza ora» / «Invia ora» move this game's saves both ways
// (`cloud_game_sync`, the button turning from the press, a toast saying how it ended: synced,
// stopped by the X, or its failure); «Scegli»
// asks G04 with the game's two versions; the way to Cloud is the parent's.
import { onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type CloudSaves, type LibraryGame } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import { latest } from '@/lib/latest'
import { applyStatus, cloud, failCloud } from '@/components/cloud/cloudState'
import { saySync, useCloudSync } from '@/components/cloud/useCloudSync'

export function useGameCloudSaves(game: Ref<LibraryGame | null>) {
  const { t } = useI18n()
  const toasts = useToasts()
  const { choose: askVersions } = useCloudSync()

  const saves = ref<CloudSaves | null>(null)
  /** «Sincronizza ora» / «Invia ora» / «Scegli» is running. */
  const busy = ref(false)

  // Rule 7: only the newest read counts (another game, a newer status).
  const reads = latest()
  async function load() {
    const g = game.value
    const fresh = reads.next()
    if (!g) return
    try {
      const found = await emu.cloud.gameSaves(g.id)
      if (fresh()) saves.value = found
    } catch (e) {
      // Read again at the next status; the sync's own failures are told by the status.
      if (fresh()) failCloud(e)
    }
  }

  watch(
    () => game.value?.id,
    () => {
      saves.value = null
      void load()
    },
  )
  // A new status (replaced whole at every change), or a transfer starting or ending: never each
  // progress step of one.
  watch(
    () => cloud.status,
    () => void load(),
  )
  watch(
    () => cloud.progress === null,
    () => void load(),
  )
  onMounted(() => void load())

  /** «Sincronizza ora» / «Invia ora»: a second press while it runs is ignored. */
  async function sync() {
    const g = game.value
    if (!g || busy.value) return
    busy.value = true
    try {
      await saySync(
        async () => applyStatus(await emu.cloud.gameSync(g.id)),
        end =>
          toasts.notify(
            t(end === 'done' ? 'details.cloud.syncedNow' : 'cloud.sync.stopped', {
              title: g.title,
            }),
          ),
      )
    } finally {
      busy.value = false
      await load()
    }
  }

  /** «Scegli»: G04 with this game's two versions (read again: they may have changed). */
  async function choose() {
    const g = game.value
    if (!g || busy.value) return
    busy.value = true
    try {
      await askVersions(g.id)
    } finally {
      busy.value = false
    }
  }

  return { saves, busy, sync, choose }
}
