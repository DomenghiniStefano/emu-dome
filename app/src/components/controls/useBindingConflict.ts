// A row's capture done (C02 remap, C03 shortcuts): the source is assigned, or, when another row
// has it, the conflict waits for «Sposta qui», «Scambia i tasti» or «Annulla» (BindingRow's
// Banner). The rules are remapTable.ts's.
import { ref, type Ref } from 'vue'
import {
  captureOutcome,
  moveChanges,
  swapChanges,
  type Binding,
  type BindingChanges,
  type BindingConflict,
} from './remapTable'

export function useBindingConflict<K extends string, S extends string>(options: {
  rows: () => readonly Binding<K, S>[]
  write: (changes: BindingChanges<K, S>) => Promise<void>
  /** `source` went to `id`, alone, moved or by a swap (the tester says so). */
  assigned?: (id: K, source: S) => void
  /** A source no row may take (C03: the shortcut button itself); `refused` names the row. */
  refuse?: (source: S) => boolean
}) {
  const conflict: Ref<BindingConflict<K, S> | null> = ref(null)
  /** The row whose last capture or «Ripristina» was refused, for its line saying why. */
  const refused: Ref<K | null> = ref(null)

  /** The capture of `id` ended on `source`. */
  async function assign(id: K, source: S) {
    refused.value = null
    if (options.refuse?.(source)) {
      refused.value = id
      return
    }
    const outcome = captureOutcome(options.rows(), id, source)
    switch (outcome.kind) {
      case 'unchanged':
        return
      case 'conflict':
        conflict.value = outcome.conflict
        return
      case 'assign':
        options.assigned?.(id, source)
        await options.write(outcome.changes)
    }
  }

  /** The conflict's answer: its changes written, the conflict gone. */
  async function resolve(changes: (c: BindingConflict<K, S>) => BindingChanges<K, S>) {
    const c = conflict.value
    if (!c) return
    conflict.value = null
    options.assigned?.(c.id, c.source)
    await options.write(changes(c))
  }

  /** «Sposta qui»: the other row is left with none. */
  const move = () => resolve(moveChanges)
  /** «Scambia i tasti». */
  const swap = () => resolve(c => swapChanges(options.rows(), c))

  return { conflict, refused, assign, move, swap }
}
