// SettingRow's pure helpers: the TV's ◀ ▶ over a row's choices, an ordered choice's list.

/** The item `dir` steps from `at`, or null past either end (◀ ▶ do not go round). */
export function neighbour<T>(items: readonly T[], at: number, dir: -1 | 1): T | null {
  const i = at + dir
  return at < 0 || i < 0 || i >= items.length ? null : (items[i] ?? null)
}

/** An ordered choice's whole list in its Dialog: the chosen ones in their order, then the others. */
export function fullOrder(all: readonly string[], chosen: readonly string[]): string[] {
  return [...chosen.filter(v => all.includes(v)), ...all.filter(v => !chosen.includes(v))]
}

/** `list` with `value` moved one place up (-1) or down (1); unchanged at an end. */
export function moveItem(list: readonly string[], value: string, dir: -1 | 1): string[] {
  const at = list.indexOf(value)
  const to = at + dir
  if (at < 0 || to < 0 || to >= list.length) return [...list]
  const out = [...list]
  out.splice(at, 1)
  out.splice(to, 0, value)
  return out
}
