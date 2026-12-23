// The search everywhere's data (Kit «CommandPalette»): its results by group, and the found part of
// a name. Pure: the caller searches, the palette draws.
import type { Component } from 'vue'

// The groups, in the order they are drawn: what is looked for most first. Ridisegno 27:
// `Suggestions` («Forse cercavi», frame r13-x02), the near misses shown when nothing matched.
export const PaletteGroup = {
  Games: 'games',
  Actions: 'actions',
  Settings: 'settings',
  Suggestions: 'suggestions',
} as const
export type PaletteGroup = (typeof PaletteGroup)[keyof typeof PaletteGroup]
const ORDER: readonly PaletteGroup[] = [
  PaletteGroup.Games,
  PaletteGroup.Actions,
  PaletteGroup.Settings,
  PaletteGroup.Suggestions,
]

/** One result: its name, where it is or what it does («Impostazioni › Video», «Game Boy
 * Advance»), a setting's current value, its icon (a game's cover comes through the `lead` slot).
 * Ridisegno 27 (frames r06-x01, r13-x01-p): `keys`, an action's shortcut as keys («L3» «R»);
 * `disabled`, a result that cannot be chosen here, its reason in `sub`. */
export interface PaletteItem {
  id: string
  group: PaletteGroup
  title: string
  sub?: string
  value?: string
  keys?: readonly string[]
  icon?: Component
  disabled?: boolean
}

/** The next result that can be chosen from `from` going `step` (+1 / -1), `from` itself
 * included; -1 when there is none that way. */
export function nextEnabled(items: readonly PaletteItem[], from: number, step: 1 | -1): number {
  for (let i = from; i >= 0 && i < items.length; i += step) if (!items[i]?.disabled) return i
  return -1
}

/** The results by group in the drawn order, empty groups left out; `index` is each result's place
 * in the whole list (the active one's). */
export function groupResults(items: readonly PaletteItem[]) {
  let index = 0
  return ORDER.map(group => ({
    group,
    items: items.filter(i => i.group === group).map(item => ({ item, index: index++ })),
  })).filter(g => g.items.length > 0)
}

/** The results in the drawn order (what the arrows walk through). */
export const drawnOrder = (items: readonly PaletteItem[]): PaletteItem[] =>
  groupResults(items).flatMap(g => g.items.map(i => i.item))

/** `title` cut where `query` is found (the first time, case ignored): the found part `mark`ed. */
export function markParts(title: string, query: string): { text: string; mark: boolean }[] {
  const q = query.trim()
  // shortcut: lower-casing that changes a string's length (rare letters) is not matched; a
  // normalised match comes with the real search's matcher.
  const at = q === '' ? -1 : title.toLocaleLowerCase().indexOf(q.toLocaleLowerCase())
  if (at < 0 || title.length !== title.toLocaleLowerCase().length)
    return [{ text: title, mark: false }]
  return [
    { text: title.slice(0, at), mark: false },
    { text: title.slice(at, at + q.length), mark: true },
    { text: title.slice(at + q.length), mark: false },
  ].filter(p => p.text !== '')
}
