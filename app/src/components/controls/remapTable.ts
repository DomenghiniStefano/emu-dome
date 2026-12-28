// C02's table: how many rows use each source, and which rows share one.
import type { RemapRow } from '@/emu'

/** How many rows use each source: a source used twice is flagged. */
export function sourceUses(rows: RemapRow[]): Map<string, number> {
  const uses = new Map<string, number>()
  for (const r of rows) if (r.source) uses.set(r.source, (uses.get(r.source) ?? 0) + 1)
  return uses
}

/** The row's source is another row's too: BindingRow's `warning`. */
export const isUsedTwice = (row: RemapRow, uses: Map<string, number>): boolean =>
  !!row.source && (uses.get(row.source) ?? 0) > 1

/** «Mostra solo le modificate»: the rows shown. */
export const shownRows = (rows: RemapRow[], changedOnly: boolean): RemapRow[] =>
  changedOnly ? rows.filter(r => r.changed) : rows

/** After the row at `at` left a list now `count` long: the index the focus goes to (the next row,
 * which took its place, else the one before), null when none is left. */
export const neighbourAt = (at: number, count: number): number | null =>
  count === 0 ? null : Math.min(at, count - 1)

/** The list shown changed while the row `focused` (at `at`) had the focus: undefined when it is
 * still there (it keeps the focus), else where the focus goes (`neighbourAt`). A reset, a capture
 * giving the default key back, or another level, under «Mostra solo le modificate». */
export const refocusAt = <Id>(focused: Id, at: number, after: Id[]): number | null | undefined =>
  after.includes(focused) ? undefined : neighbourAt(at, after.length)

// ---- Capturing a source for a row (C02's buttons, C03's shortcuts) ----
//
// Both tables bind an id (a game button, a shortcut) to a source (a position or a key). A source
// already given to another row is not taken from it silently: the screen asks to swap the two.

/** One row of such a table: its id and the source it has (null: none). */
export interface Binding<K extends string, S extends string> {
  id: K
  source: S | null
}

/** The changes one write makes: id → its new source (null: none). */
export type BindingChanges<K extends string, S extends string> = Partial<Record<K, S | null>>

/** «… è già … Scambiali?»: `source`, captured for `id`, is the source of `other`. */
export interface BindingConflict<K extends string, S extends string> {
  id: K
  other: K
  source: S
}

/** What capturing `source` for `id` does. */
export type CaptureOutcome<K extends string, S extends string> =
  | { kind: 'unchanged' }
  | { kind: 'conflict'; conflict: BindingConflict<K, S> }
  | { kind: 'assign'; changes: BindingChanges<K, S> }

/** Nothing (no such row, or the source it already has), a conflict, or one change. */
export function captureOutcome<K extends string, S extends string>(
  rows: readonly Binding<K, S>[],
  id: K,
  source: S,
): CaptureOutcome<K, S> {
  const row = rows.find(r => r.id === id)
  if (!row || row.source === source) return { kind: 'unchanged' }
  const other = rows.find(r => r.id !== id && r.source === source)
  if (other) return { kind: 'conflict', conflict: { id, other: other.id, source } }
  return { kind: 'assign', changes: { [id]: source } as BindingChanges<K, S> }
}

/** «Sposta qui»: the captured source to its row, the other row left with none. */
export function moveChanges<K extends string, S extends string>(
  c: BindingConflict<K, S>,
): BindingChanges<K, S> {
  return { [c.id]: c.source, [c.other]: null } as BindingChanges<K, S>
}

/** «Scambia i tasti»: the captured source to its row, that row's old source to the other one. */
export function swapChanges<K extends string, S extends string>(
  rows: readonly Binding<K, S>[],
  c: BindingConflict<K, S>,
): BindingChanges<K, S> {
  const mine = rows.find(r => r.id === c.id)?.source ?? null
  return { [c.id]: c.source, [c.other]: mine } as BindingChanges<K, S>
}
