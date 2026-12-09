// EmuDome's folder on Google Drive (docs/decisions.md, «EmuDome's folder on Drive»): the folder
// question after a sign-in (the folders found, «Usa questa cartella», a new one by name, «Più
// tardi»), the same question from the Cloud section's «Cambia cartella» (`done` closes it once an
// answer went through), and its «Rinomina» / «Apri in Google Drive». Each answer is the new
// status. Each is a user action (`userAction`): its button turns while it runs, a second
// press is ignored, and every attempt says how it ended.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type CloudFolder, type CloudStatus } from '@/emu'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { useToasts } from '@/composables/useToasts'
import { latest } from '@/lib/latest'
import { applyStatus, failCloud, userAction } from './cloudState'
import { firstChoice, nameReady } from './cloudFolder'

/** A command that answers the status: applied, or its failure told. True when it went through. */
const answer = (call: () => Promise<CloudStatus>): Promise<boolean> =>
  userAction(async () => applyStatus(await call()))

/** The folder question's three answers. */
export type FolderAnswer = 'use' | 'create' | 'skip'

/** The folder question: the folders found on Drive and the three answers. `done`: called once an
 * answer went through (the Cloud section's «Cambia cartella» closes then). */
export function useFolderQuestion(done: () => void = () => {}) {
  /** Null while Drive is asked. */
  const folders = ref<CloudFolder[] | null>(null)
  const chosen = ref<string | null>(null)
  const name = ref('')
  /** The answer being sent (its button turns); the others wait. */
  const running = ref<FolderAnswer | null>(null)
  const busy = computed(() => running.value !== null)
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

  async function run(which: FolderAnswer, call: () => Promise<CloudStatus>) {
    if (running.value !== null) return
    running.value = which
    try {
      if (await answer(call)) done()
    } finally {
      running.value = null
    }
  }

  const use = () => {
    const id = chosen.value
    if (id !== null) void run('use', () => emu.cloud.chooseFolder(id))
  }
  const create = () => {
    if (nameReady(name.value)) void run('create', () => emu.cloud.createFolder(name.value))
  }
  const skip = () => void run('skip', () => emu.cloud.skipFolder())

  return { folders, chosen, name, running, busy, use, create, skip }
}

/** The Cloud section's folder row: rename it, open it on the Drive website. */
export function useFolderRow() {
  const { t } = useI18n()
  const toasts = useToasts()
  const streamer = useStreamerMode()
  const busy = ref(false)
  /** «Apri in Google Drive» is asking the system to open it. */
  const opening = ref(false)

  async function rename(name: string): Promise<boolean> {
    if (busy.value || !nameReady(name)) return false
    busy.value = true
    try {
      const done = await answer(() => emu.cloud.renameFolder(name))
      if (done)
        toasts.notify(
          streamer.on.value
            ? t('cloud.folder.renamedHidden')
            : t('cloud.folder.renamed', { name: name.trim() }),
        )
      return done
    } finally {
      busy.value = false
    }
  }

  async function open() {
    if (opening.value) return
    opening.value = true
    try {
      await userAction(() => emu.cloud.openFolder())
    } finally {
      opening.value = false
    }
  }

  return { busy, opening, rename, open }
}
