// The phone's Snackbar for a save made in the quick menu (frame r06-g07-menu-rapido-p, Kit
// «QuickMenu»: outcomes are Snackbars in every density): posted when the line appears, never at
// mount (item 32), about this game only (item 48). Its «Annulla» calls the backend directly, so it
// still works once the menu has closed (a load has its own Snackbar, useGameEvents' `loadedToast`).
import { watch } from 'vue'
import type { ToastOptions } from '@/components/toasts/toasts'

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
      action: { label: o.label(), name: o.name(), run: o.undo },
      game: o.game(),
    })
  })
}
