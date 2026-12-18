// Where the focus is in the TV library, for the shell's keys' bar (shell/tvHints.ts): the head's
// «Riprendi» or «Gioca», a «Dettagli del gioco» (the head's, or a card of a game not reachable), or
// a cover (A its details, X plays). TvLibrary writes it on each focus and puts it back on leaving.
import { ref } from 'vue'

export type LibraryAt = 'resume' | 'play' | 'details' | 'cover'

export const tvLibraryAt = ref<LibraryAt>('cover')
