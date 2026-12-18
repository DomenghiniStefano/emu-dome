// Ridisegno 17: the toasts and the Drive push bars in one stack. The bars stay in the shell (inside
// its nav scope, so the controller reaches «Riprova» and the ×) in the same place as the toasts;
// CloudPushBars measures their column and the toast host rises above it, so the two never overlap.
import { ref } from 'vue'

/** The push bars' column height plus the gap above it, in CSS px; 0 with no bar. */
export const toastLift = ref(0)

/** The toast host, raised by `--toast-lift` (set from `toastLift`). */
export const TOAST_LIFTED = '-translate-y-(--toast-lift)'
