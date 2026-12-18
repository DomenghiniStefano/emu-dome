// Where the focus goes back to in Saves: the list's row of the game that was open (its
// `data-saves-game`), else the list's first row, else the search.

/** Focuses the row of `game` in `root`, falling back to the first row, then the search. */
export function focusGameRow(root: HTMLElement, game: string | null) {
  const at = (sel: string) => root.querySelector<HTMLElement>(sel)
  const row = game ? at(`[data-saves-game="${CSS.escape(game)}"]`) : null
  ;(row ?? at('[data-saves-game]') ?? at('input'))?.focus()
}
