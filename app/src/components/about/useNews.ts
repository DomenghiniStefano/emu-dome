// The «Novità» page's state (`about.news`, #209): every version's notes from Rust and the version
// that runs. A failure reaches the user (useErrorSink).
import { onMounted, ref } from 'vue'
import { emu, type ReleaseNotes } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'

export function useNews() {
  const failWith = useErrorSink()
  const notes = ref<ReleaseNotes[]>([])
  const version = ref('')

  onMounted(async () => {
    try {
      const [list, running] = await Promise.all([emu.about.news(), emu.appVersion()])
      notes.value = list
      version.value = running
    } catch (e) {
      failWith(e)
    }
  })

  return { notes, version }
}
