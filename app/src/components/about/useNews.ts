// The «Novità» page's state (`about.news`, #209): every version's notes from Rust and the version
// that runs. A failure reaches the user (useErrorSink).
import { onMounted, ref } from 'vue'
import { emu, type ReleaseNotes } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'

export function useNews() {
  const failWith = useErrorSink()
  /** Null until they are read, and when they could not be. */
  const notes = ref<ReleaseNotes[] | null>(null)
  const reading = ref(true)
  const version = ref('')

  onMounted(async () => {
    try {
      const [list, running] = await Promise.all([emu.about.news(), emu.appVersion()])
      notes.value = list
      version.value = running
    } catch (e) {
      failWith(e)
    } finally {
      reading.value = false
    }
  })

  return { notes, reading, version }
}
