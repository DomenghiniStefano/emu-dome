// A row that leaves a table while it has the focus (C02 under «Mostra solo le modificate»: a
// reset, a capture giving the default key back, another level) hands the focus to its neighbour,
// or to `fallback` when none is left, so it never falls to the page's body. Rows are the table's
// `ed-bind` (BindingRow), their field `ed-capture`.
import { nextTick, watch, type Ref } from 'vue'
import { refocusAt } from './remapTable'

export function useRowRefocus<Row, Id>(
  shown: Readonly<Ref<readonly Row[]>>,
  idOf: (row: Row) => Id,
  table: Ref<HTMLElement | null>,
  fallback: () => HTMLElement | null | undefined,
) {
  // The watcher runs before the DOM update: the focused row is read from the old table.
  watch(shown, async (list, old) => {
    const rows = [...(table.value?.querySelectorAll('[data-slot="ed-bind"]') ?? [])]
    const at = rows.findIndex(row => row.contains(document.activeElement))
    if (at < 0 || at >= old.length) return
    const to = refocusAt(idOf(old[at]!), at, list.map(idOf))
    if (to === undefined) return
    await nextTick()
    // A row the table kept, or a dialog, may hold the focus already.
    if (document.activeElement && document.activeElement !== document.body) return
    const fields = table.value?.querySelectorAll<HTMLElement>('[data-slot="ed-capture"]') ?? []
    ;(to === null ? fallback() : fields[to])?.focus()
  })
}
