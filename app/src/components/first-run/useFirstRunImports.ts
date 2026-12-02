// First run S06: the optional imports of saves (DeSmuME's folder, any other folder). A row picks
// a folder, then imports the saves that match library games.
import { computed, ref } from 'vue'
import { emu, type FolderImport } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import type { ImportState } from './imports'
import { library } from '@/lib/library'

/** The two actions a row starts: looking at a picked folder, importing its matches. */
export type ImportAction = 'pick' | 'import'

export function useFirstRunImports(onError: ErrorSink) {
  const imports = ref<Record<FolderImport, ImportState>>({
    desmume: { found: null, imported: null },
    any: { found: null, imported: null },
  })
  /** The action running (its row's button turns); the other rows wait meanwhile. */
  const running = ref<{ what: FolderImport; kind: ImportAction } | null>(null)
  const busy = computed(() => running.value !== null)

  async function work(what: FolderImport, kind: ImportAction, job: () => Promise<void>) {
    if (running.value !== null) return
    running.value = { what, kind }
    try {
      await job()
    } catch (e) {
      onError(e)
    } finally {
      running.value = null
    }
  }

  /** Looks at a folder the user picks: how many saves, and which match library games. */
  const pickFolder = (what: FolderImport) =>
    work(what, 'pick', async () => {
      const found = await emu.saves.importFolder(
        what,
        library.games.map(g => g.id),
      )
      if (found) imports.value = { ...imports.value, [what]: { found, imported: null } }
    })

  /** Imports the matching saves the folder offered. */
  const importAll = (what: FolderImport) => {
    const found = imports.value[what].found
    if (!found) return Promise.resolve()
    return work(what, 'import', async () => {
      const n = await emu.saves.importMany(found.folder, found.matches)
      imports.value = { ...imports.value, [what]: { found, imported: n } }
    })
  }

  return { imports, busy, running, pickFolder, importAll }
}
