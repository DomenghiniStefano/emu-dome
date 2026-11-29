// «I tuoi dispositivi» and «Attività recenti» (Trello #31): read when their tab opens and again
// after each sync or status change that may have added to them. Rule 7: only the newest answer
// is shown. While a read runs `loading` says so (the rows shown stay); a first read that failed
// keeps its failure in `error`, and `retry` (the user's «Riprova») reads again.
import { onMounted, ref, watch, type Ref } from 'vue'
import { emu, type CloudActivity, type CloudDevice } from '@/emu'
import { latest } from '@/lib/latest'
import { cloud, failCloud, userAction } from './cloudState'

export interface CloudList<T> {
  /** Null until the first answer. */
  rows: Ref<T[] | null>
  loading: Ref<boolean>
  error: Ref<unknown>
  retry: () => void
}

function useCloudList<T>(read: () => Promise<T[]>): CloudList<T> {
  const rows = ref<T[] | null>(null) as Ref<T[] | null>
  const loading = ref(false)
  const error = ref<unknown>(null)
  const loads = latest()
  /** One read; its failure is thrown to the caller, kept in `error` while nothing was read. */
  async function read1() {
    const fresh = loads.next()
    loading.value = true
    try {
      const got = await read()
      if (!fresh()) return
      rows.value = got
      error.value = null
    } catch (e) {
      if (fresh() && rows.value === null) error.value = e
      if (fresh()) throw e
    } finally {
      if (fresh()) loading.value = false
    }
  }
  async function load() {
    try {
      await read1()
    } catch (e) {
      failCloud(e)
    }
  }
  onMounted(load)
  // Each value watched on its own: a getter returning a new array fires at every status event.
  watch(
    [
      () => cloud.status?.lastSync,
      () => cloud.status?.syncing,
      () => cloud.status?.conflicts.length,
    ],
    () => void load(),
  )
  return { rows, loading, error, retry: () => void userAction(read1) }
}

/** Every device that published its library list, this one first. */
export const useCloudDevices = () => useCloudList<CloudDevice>(emu.cloud.devices)

/** What the sync did since the app started, newest first. */
export const useCloudActivity = () => useCloudList<CloudActivity>(emu.cloud.activity)
