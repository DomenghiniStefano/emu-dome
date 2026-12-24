// «Cerca di nuovo i giochi» (#471: the library's «Aggiungi giochi», «Cartelle dei giochi»): every
// chosen folder searched again (`library_scan`). `busy` from the press, and while any search runs,
// so the button turns at once; once the search it started ends, a toast says how many games came
// in. A failure to start is a toast. The toast is this screen's: gone with it, nothing is said.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { emu } from '@/emu'
import { library } from '@/lib/library'

export function useRescan() {
  const { t } = useI18n()
  const toasts = useToasts()
  const failWith = useErrorSink()
  /** Pressed, until the search it started ends. */
  const asked = ref(false)
  /** The search was seen running since the press. */
  let seen = false
  let before = 0

  async function rescan() {
    if (asked.value || library.scanning) return
    asked.value = true
    seen = false
    before = library.games.length
    try {
      await emu.library.scan()
    } catch (e) {
      asked.value = false
      failWith(e)
    }
  }

  watch(
    () => library.scanning,
    on => {
      if (on) {
        seen = true
        return
      }
      if (!asked.value || !seen) return
      asked.value = false
      const n = Math.max(0, library.games.length - before)
      toasts.notify(t('library.folders.found', { n }, n))
    },
  )

  return { busy: computed(() => asked.value || library.scanning), rescan }
}
