// The ways games come into the library, for every screen that offers them (the library's
// «Aggiungi giochi», E01, the game that cannot start, the first run): a folder, files picked one by
// one, or another folder in place of one that cannot be read. One at a time: `busy` says which
// runs (its button turns), and a second press meanwhile does nothing. A failure is a toast; how
// the scan went, L11.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useToasts } from '@/composables/useToasts'
import { addFiles, chooseFolder, replaceFolder } from '@/lib/library'

/** What is running: a folder added, files added, or the folder at `path` replaced. */
export type AddingWay =
  { kind: 'folder' } | { kind: 'files' } | { kind: 'replace'; path: string; again: boolean }

export function useAddGames() {
  const { t } = useI18n()
  const toasts = useToasts()
  const busy = ref<AddingWay | null>(null)

  async function run(way: AddingWay, task: () => Promise<string | null>) {
    if (busy.value) return
    busy.value = way
    try {
      const failed = await task()
      if (failed) toasts.fail(failed)
    } finally {
      busy.value = null
    }
  }

  return {
    busy,
    addFolder: () => run({ kind: 'folder' }, chooseFolder),
    addFiles: () => run({ kind: 'files' }, () => addFiles(t('library.dialogFilter'))),
    /** `again`: the same folder chosen again (its permission back), the picker opened on it. */
    replaceFolder: (path: string, again: boolean) =>
      run({ kind: 'replace', path, again }, () => replaceFolder(path, again)),
  }
}
