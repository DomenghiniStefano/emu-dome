// What a games search added, said once it ends (package SCHERMATE.md 02 «L11», a02-016): a Snackbar
// «N giochi aggiunti», in place of the Banner that said it before. Only a search that added games
// says something; the files it skipped stay a Banner (LibraryBanners, E10). Said on a change of
// `library.lastScan`, never for a search that ended before the Library was shown.
import { watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { library } from '@/lib/library'

export function useScanSnackbar(notify: (text: string) => void) {
  const { t } = useI18n()
  watch(
    () => library.lastScan,
    scan => {
      if (scan && scan.added > 0) notify(t('library.added.title', { n: scan.added }, scan.added))
    },
  )
}
