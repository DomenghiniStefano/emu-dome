// The licences page's state (`about.lic`): the rows from Rust, and the texts of the one opened.
// A failure reaches the user (useErrorSink); the texts of a row closed or changed meanwhile are
// dropped (rule 7).
import { onMounted, ref, shallowRef } from 'vue'
import { emu, type Licence } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { latest } from '@/lib/latest'
import { licenceText } from './licences'

/** One licence file's text: its paragraphs, each in the steps the d-pad takes. */
export interface LicenceText {
  file: string
  paragraphs: string[][]
}

export function useLicences() {
  const failWith = useErrorSink()
  const rows = ref<Licence[]>([])
  const opened = ref<Licence | null>(null)
  /** Null while they are being read; empty when they could not be. */
  const texts = shallowRef<LicenceText[] | null>(null)
  const opens = latest()

  onMounted(async () => {
    try {
      rows.value = await emu.about.licences()
    } catch (e) {
      failWith(e)
    }
  })

  /** Shows `row`'s licence files, in order. */
  async function open(row: Licence) {
    const fresh = opens.next()
    opened.value = row
    texts.value = null
    try {
      const read = await Promise.all(
        row.files.map(async file => ({
          file,
          paragraphs: licenceText(await emu.about.licenceText(row.id, file)),
        })),
      )
      if (fresh()) texts.value = read
    } catch (e) {
      if (!fresh()) return
      texts.value = []
      failWith(e)
    }
  }

  function close() {
    opens.next()
    opened.value = null
    texts.value = null
  }

  return { rows, opened, texts, open, close }
}
