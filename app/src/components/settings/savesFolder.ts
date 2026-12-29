// «Cartella dei salvataggi» (`saves.savedir`, #511), the pure part: which step the Dialog is on,
// what the bar shows, what the toast says once the saves moved. The move itself is Rust's
// (`saves_folder.rs`, `emudome_core::saves_move`).
import type { MessageKey } from '@/i18n/typed'
import type { SavesMoved, SavesMoveProgress } from '@/emu'

/** Where the Dialog is: the folder the saves are in, the move asked for, the move running. */
export const SavesFolderStep = {
  Where: 'where',
  Confirm: 'confirm',
  Moving: 'moving',
} as const
export type SavesFolderStep = (typeof SavesFolderStep)[keyof typeof SavesFolderStep]

/** The bar: the bytes copied of the whole (by bytes: a 3DS state weighs more than a `.sav`), and
 * the files in figures. Before the first progress, or with nothing to copy, no known length. */
export function moveBar(p: SavesMoveProgress | null): {
  value: number | null
  max: number
  files: number
  total: number
} {
  const files = p?.files ?? 0
  const total = p?.totalFiles ?? 0
  if (!p || p.totalBytes === 0) return { value: null, max: 100, files, total }
  return { value: p.bytes, max: p.totalBytes, files, total }
}

/** What the toast says once the saves moved: where they went, then the files that stayed in the
 * old folder if any (a file changed after its copy, or one the system would not let go). */
export function movedNotice(m: SavesMoved): { key: MessageKey; left: number } {
  return { key: m.custom ? 'savesFolder.done' : 'savesFolder.doneHome', left: m.left }
}
