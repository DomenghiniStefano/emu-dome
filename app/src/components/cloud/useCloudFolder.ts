// EmuDome's folder on Google Drive (docs/decisions.md, «EmuDome's folder on Drive»): the folder
// question after a sign-in (the folders found, «Usa questa cartella», a new one by name, «Più
// tardi») and the Cloud section's «Rinomina la cartella» / «Apri in Google Drive». Each answer is
// the new status; a failure is told through failCloud.
import { onMounted, ref } from 'vue'
import { emu, type CloudFolder, type CloudStatus } from '@/emu'
import { latest } from '@/lib/latest'
import { applyStatus, failCloud } from './cloudState'
import { firstChoice, nameReady } from './cloudFolder'

/** A command that answers the status: applied, or its failure told. True when it went through. */
async function answer(call: () => Promise<CloudStatus>): Promise<boolean> {
  try {
    applyStatus(await call())
    return true
  } catch (e) {
    failCloud(e)
    return false
  }
}

/** The folder question: the folders found on Drive and the three answers. */
export function useFolderQuestion() {
  /** Null while Drive is asked. */
  const folders = ref<CloudFolder[] | null>(null)
  const chosen = ref<string | null>(null)
  const name = ref('')
  const busy = ref(false)
  const loads = latest()

  async function load() {
    const fresh = loads.next()
    try {
      const found = await emu.cloud.folders()
      if (!fresh()) return
      folders.value = found.folders
      chosen.value = firstChoice(found.folders)
      if (name.value === '') name.value = found.defaultName
    } catch (e) {
      if (!fresh()) return
      // Drive did not answer: the question offers a new folder only.
      folders.value = []
      failCloud(e)
    }
  }
  onMounted(load)

  async function run(call: () => Promise<CloudStatus>) {
    if (busy.value) return
    busy.value = true
    try {
      await answer(call)
    } finally {
      busy.value = false
    }
  }

  const use = () => {
    const id = chosen.value
    if (id !== null) void run(() => emu.cloud.chooseFolder(id))
  }
  const create = () => {
    if (nameReady(name.value)) void run(() => emu.cloud.createFolder(name.value))
  }
  const skip = () => void run(() => emu.cloud.skipFolder())

  return { folders, chosen, name, busy, use, create, skip }
}

/** The Cloud section's folder row: rename it, open it on the Drive website. */
export function useFolderRow() {
  const busy = ref(false)

  async function rename(name: string): Promise<boolean> {
    if (busy.value || !nameReady(name)) return false
    busy.value = true
    try {
      return await answer(() => emu.cloud.renameFolder(name))
    } finally {
      busy.value = false
    }
  }

  async function open() {
    try {
      await emu.cloud.openFolder()
    } catch (e) {
      failCloud(e)
    }
  }

  return { busy, rename, open }
}
