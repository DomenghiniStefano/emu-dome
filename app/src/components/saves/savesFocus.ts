// Where the focus goes back to in Saves: the list's row of the game that was open (its
// `data-saves-game`), else the list's first row, else the search.

/** Focuses the row of `game` in `root`, falling back to the first row, then the search. */
export function focusGameRow(root: HTMLElement, game: string | null) {
  const at = (sel: string) => root.querySelector<HTMLElement>(sel)
  const row = game ? at(`[data-saves-game="${CSS.escape(game)}"]`) : null
  ;(row ?? at('[data-saves-game]') ?? at('input'))?.focus()
}

/**
 * After quick save `slot` was deleted and the saves came back (SaveSlot's `data-save-slot`): the
 * next slot with actions takes the focus, else the one before; false when none has any (the
 * caller then focuses its first control). V02 only: the game details' list drops empty slots.
 */
export function focusNeighbourSlot(root: HTMLElement, slot: number): boolean {
  const tiles = [...root.querySelectorAll<HTMLElement>('[data-save-slot]')]
  const at = tiles.findIndex(x => x.dataset.saveSlot === String(slot))
  const withActions = (x: HTMLElement) => x.querySelector<HTMLElement>('button')
  const next =
    tiles.slice(at + 1).find(withActions) ??
    tiles.slice(0, Math.max(at, 0)).reverse().find(withActions)
  const button = next ? withActions(next) : null
  button?.focus()
  return !!button
}
