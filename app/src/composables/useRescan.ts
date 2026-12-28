// «Cerca di nuovo i giochi» (#471: the library's «Aggiungi giochi», «Cartelle dei giochi»): every
// chosen folder searched again (`library_scan`). `busy` from the press, and while any search runs,
// so the button turns at once. `say` («Cartelle dei giochi»): once the search it started ends, a
// toast says how many games came in, the scan's own count (`library.lastScan`, rule 7: only a scan
// that started after the press); the library's menu says nothing, the Library's own Snackbar does
// (useScanSnackbar). A failure to start is a toast. The toast is this screen's: gone with it,
// nothing is said.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { emu } from '@/emu'
import { library } from '@/lib/library'

export function useRescan(opts: { say?: boolean } = {}) {
  const { t } = useI18n()
  const toasts = useToasts()
  const failWith = useErrorSink()
  /** Pressed, until a search started after the press ends. */
  const asked = ref(false)
  /** `library.scans` at the press: the search it started has a higher number. */
  let after = 0

  async function rescan() {
    if (asked.value || library.scanning) return
    asked.value = true
    after = library.scans
    try {
      await emu.library.scan()
    } catch (e) {
      asked.value = false
      failWith(e)
    }
  }

  watch(
    () => library.lastScan,
    done => {
      if (!asked.value || !done || done.run <= after) return
      asked.value = false
      const n = done.added
      if (opts.say) toasts.notify(t('library.folders.found', { n }, n))
    },
  )

  return { busy: computed(() => asked.value || library.scanning), rescan }
}
