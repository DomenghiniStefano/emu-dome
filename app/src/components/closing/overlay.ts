// The look of ClosingOverlay.vue.
import { cn } from '@/design-system/lib/cn'
import { SnackbarHostForm } from '@/design-system/components/snackbar'
import { snackbarHostVariants } from '@/design-system/components/snackbar/variants'

/** A transparent layer over the whole window that takes the clicks while the app closes. */
export const CLOSING_SHIELD = 'fixed inset-0 z-dialog'
/** Where the strip goes: the Snackbars' place over the game (top centre), over the window, clear
 * of the phone's system bars and notch (#161). */
export const CLOSING_HOST = cn(
  snackbarHostVariants({ form: SnackbarHostForm.Game }),
  'fixed top-(--closing-top) right-(--closing-right) left-(--closing-left)',
)
