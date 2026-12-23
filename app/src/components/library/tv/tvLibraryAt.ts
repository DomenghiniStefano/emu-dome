// Where the focus is in the TV library, for the shell's keys' bar (shell/tvHints.ts): the head's
// «Riprendi» or «Gioca», a «Dettagli del gioco» (the head's, or a card of a game not reachable), or
// a cover (A its details, X plays), or the empty library's buttons. TvLibrary writes it on each
// focus and puts it back on leaving; LibraryEmpty writes `empty` while it is shown.
import { ref } from 'vue'

export type LibraryAt = 'resume' | 'play' | 'details' | 'cover' | 'empty'

export const tvLibraryAt = ref<LibraryAt>('cover')
