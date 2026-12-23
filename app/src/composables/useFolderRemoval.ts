// «Togli» on a list of game folders (Settings' «Cartelle scelte», the first run's S02): one removal
// at a time, and the focus once its row is gone with the X that held it: the next row's X, else the
// previous one's, else the add button, unless it was moved elsewhere meanwhile. The row may go
// after the command answered, or although it failed (the setting is written before the library's
// file): the folder is waited for, not the command.
import { ref, watch, type Ref } from 'vue'
import { useErrorSink } from '@/composables/useToasts'
import { emu } from '@/emu'
import { focusAfterRemoval } from '@/lib/library'

type Drawn = Ref<{ $el: HTMLElement } | null>

/** `folders`: the paths listed now; `list` and `addButton`: where the focus can go. */
export function useFolderRemoval(folders: () => readonly string[], list: Drawn, addButton: Drawn) {
  const failWith = useErrorSink()
  /** The folder being removed: its button turns. */
  const removing = ref<string | null>(null)
  /** The last folder asked to go and its place, until the list without it is drawn. */
  const pending = ref<{ path: string; at: number } | null>(null)

  async function remove(path: string) {
    if (removing.value !== null) return
    removing.value = path
    pending.value = { path, at: folders().indexOf(path) }
    try {
      await emu.library.removeFolder(path)
    } catch (e) {
      failWith(e)
    } finally {
      removing.value = null
    }
  }

  watch(
    () => pending.value !== null && !folders().includes(pending.value.path),
    gone => {
      if (!gone || !pending.value) return
      const { at } = pending.value
      pending.value = null
      if (document.activeElement !== document.body) return
      const xs = [...(list.value?.$el.querySelectorAll<HTMLElement>('[data-slot="ed-btn"]') ?? [])]
      const next = focusAfterRemoval(at, xs.length)
      ;(next < 0 ? addButton.value?.$el : xs[next])?.focus()
    },
    { flush: 'post' },
  )

  return { removing, remove }
}
