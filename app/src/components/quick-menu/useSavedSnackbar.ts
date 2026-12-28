// The Snackbar of a save made in the quick menu (frame a06-237, DS.md «QuickMenu» «Esiti»): posted
// when the line appears, never at mount (item 32), about this game only (item 48). One key for all
// of them: a newer save takes the place of the one shown, since the backend undoes only the last.
// Its «Annulla» calls the backend directly, so it still works once the menu has closed (a load has
// its own Snackbar, useGameEvents' `loadedToast`).
import { watch } from 'vue'
import type { ToastOptions } from '@/components/toasts/toasts'

/** The toasts' key of the saves made in the menu. */
export const SAVE_UNDO_KEY = 'qm-save'

export interface SavedSnackbar {
  /** The save's line while it can be undone, else undefined. */
  text: () => string | undefined
  notify: (text: string, options: ToastOptions) => void
  label: () => string
  /** The action's accessible name («Annulla il salvataggio»). */
  name: () => string
  undo: () => void
  game: () => string
}

export function useSavedSnackbar(o: SavedSnackbar): void {
  watch(o.text, text => {
    if (!text) return
    o.notify(text, {
      key: SAVE_UNDO_KEY,
      action: { label: o.label(), name: o.name(), run: o.undo },
      game: o.game(),
    })
  })
}
