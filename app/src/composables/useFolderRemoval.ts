// Removing a game folder from a list of them (the first run's S02 «Togli», «Cartelle dei giochi»'s
// «Scollega», #471): one removal at a time, and the focus once its row is gone with the button that
// held it: the next row's remove button (`data-folder-remove`), else the previous one's, else the
// add button, unless it was moved elsewhere meanwhile. The row may go after the command answered,
// or although it failed (the setting is written before the library's file): the folder is waited
// for, not the command.
//
// `undo` («Scollega»): the Snackbar «Cartella scollegata» with «Annulla», which adds the folder back
// (TV's Snackbar drops its action: none there); the folder can come back until the Snackbar is gone,
// then `releaseFolder` (a picked Android folder gives its read permission back only then).
import { ref, watch, type Ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { emu } from '@/emu'
import { ignore, report } from '@/lib/errors'
import { focusAfterRemoval } from '@/lib/library'

type Drawn = Ref<{ $el: HTMLElement } | null>

/** `folders`: the paths listed now; `list` and `addButton`: where the focus can go. */
export function useFolderRemoval(
  folders: () => readonly string[],
  list: Drawn,
  addButton: Drawn,
  opts: { undo?: boolean } = {},
) {
  const { t } = useI18n()
  const failWith = useErrorSink()
  const toasts = opts.undo ? useToasts() : null
  /** The folder being removed: its button turns. */
  const removing = ref<string | null>(null)
  /** The last folder asked to go and its place, until the list without it is drawn. */
  const pending = ref<{ path: string; at: number } | null>(null)

  async function remove(path: string) {
    if (removing.value !== null) return
    removing.value = path
    pending.value = { path, at: folders().indexOf(path) }
    try {
      await emu.library.removeFolder(path, !!toasts)
      // The release waits for «Annulla»'s answer: a folder back keeps its permission.
      let restored: Promise<unknown> = Promise.resolve()
      toasts?.notify(t('library.folders.unlinked'), {
        action: {
          label: t('library.folders.undo'),
          run: () => report((restored = emu.library.restoreFolder(path))),
        },
        gone: () =>
          void restored
            .catch(() => undefined)
            .then(() =>
              ignore(emu.library.releaseFolder(path), 'the permission goes back at the next start'),
            ),
      })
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
      const xs = [...(list.value?.$el.querySelectorAll<HTMLElement>('[data-folder-remove]') ?? [])]
      const next = focusAfterRemoval(at, xs.length)
      ;(next < 0 ? addButton.value?.$el : xs[next])?.focus()
    },
    { flush: 'post' },
  )

  return { removing, remove }
}
