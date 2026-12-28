// First run, step 3 (S05): the saves of another emulator (DeSmuME's folder, any other folder). A
// row's «Scegli una cartella…» looks at the folder picked and imports at once the saves that match
// library games (a01-140 → a01-142); the row then says how many.
import { computed, ref } from 'vue'
import { emu, type FolderImport } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { library } from '@/lib/library'

export function useFirstRunImports(onError: ErrorSink) {
  /** Saves imported per row; null: no folder picked yet. */
  const imported = ref<Record<FolderImport, number | null>>({ desmume: null, any: null })
  /** The row whose folder is being read and imported (its button turns); the other waits. */
  const running = ref<FolderImport | null>(null)
  /** The last import done, for the live region: its row and how many. */
  const last = ref<{ what: FolderImport; n: number } | null>(null)
  /** Some saves came in: the step says «Salvataggi importati». */
  const any = computed(() => Object.values(imported.value).some(n => (n ?? 0) > 0))

  async function pick(what: FolderImport) {
    if (running.value !== null) return
    running.value = what
    try {
      const found = await emu.saves.importFolder(
        what,
        library.games.map(g => g.id),
      )
      if (!found) return
      const n = found.matches.length ? await emu.saves.importMany(found.folder, found.matches) : 0
      imported.value = { ...imported.value, [what]: n }
      last.value = { what, n }
    } catch (e) {
      onError(e)
    } finally {
      running.value = null
    }
  }

  return { imported, running, last, any, pick }
}
