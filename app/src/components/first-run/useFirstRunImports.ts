// First run, step 3 (S05): the saves of another emulator (DeSmuME's folder, any other folder). A
// row's «Scegli una cartella…» looks at the folder picked and imports at once the saves that match
// library games (a01-140 → a01-142); the row then says how many, or how many it found with none
// matching a game (a wrong folder and wrong file names do not look the same).
import { computed, ref } from 'vue'
import { emu, type FolderImport } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { library } from '@/lib/library'

/** A folder's import: the saves imported, and the saves it held (matched to a game or not). */
export interface FolderResult {
  n: number
  found: number
}

export function useFirstRunImports(onError: ErrorSink) {
  /** Per row: the saves imported and the saves the folder held; null: no folder picked yet. */
  const imported = ref<Record<FolderImport, FolderResult | null>>({ desmume: null, any: null })
  /** The row whose folder is being read and imported (its button turns); the other waits. */
  const running = ref<FolderImport | null>(null)
  /** The last import done, for the live region: its row and its result. */
  const last = ref<({ what: FolderImport } & FolderResult) | null>(null)
  /** Some saves came in: the step says «Salvataggi importati». */
  const any = computed(() => Object.values(imported.value).some(r => (r?.n ?? 0) > 0))

  async function pick(what: FolderImport) {
    if (running.value !== null) return
    running.value = what
    try {
      const found = await emu.saves.importFolder(
        what,
        library.games.map(g => g.id),
      )
      if (!found) return
      // Called with no match too: it is what gives a picked Android folder's permission back.
      const n = await emu.saves.importMany(found.folder, found.matches)
      const result = { n, found: found.found }
      imported.value = { ...imported.value, [what]: result }
      last.value = { what, ...result }
    } catch (e) {
      onError(e)
    } finally {
      running.value = null
    }
  }

  return { imported, running, last, any, pick }
}
