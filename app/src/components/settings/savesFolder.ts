// «Cartella dei salvataggi» (`saves.savedir`, #511), the pure part: which step the Dialog is on,
// whether it moves the saves or tells where they are, what the bar shows, what the toast says once
// the saves moved. The move itself is Rust's (`saves_folder.rs`, `emudome_core::saves_move`).
import type { MessageKey } from '@/i18n/typed'
import { isErrorCode } from '@/i18n/labels'
import type { SavesLocation, SavesMoved, SavesMoveProgress } from '@/emu'

/** Where the Dialog is: the folder the saves are in, the move asked for, the move running, the
 * offer to use the saves a folder already holds (a move refused there). */
export const SavesFolderStep = {
  Where: 'where',
  Confirm: 'confirm',
  Moving: 'moving',
  Adopt: 'adopt',
} as const
export type SavesFolderStep = (typeof SavesFolderStep)[keyof typeof SavesFolderStep]

/** What the Dialog does: move the saves, or (their folder gone, or the file saying where they are
 * unreadable) tell EmuDome where they are, nothing copied (`saves_relocate`). */
export const SavesFolderMode = {
  Move: 'move',
  Find: 'find',
} as const
export type SavesFolderMode = (typeof SavesFolderMode)[keyof typeof SavesFolderMode]

/** The saves cannot be used where they are said to be: the Dialog asks where they are. */
export function folderMode(location: SavesLocation | null): SavesFolderMode {
  return location?.problem ? SavesFolderMode.Find : SavesFolderMode.Move
}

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
 * old folder if any (a file changed after its copy, or one the system would not let go), the
 * entries there that are not EmuDome's (never moved), and the leftovers set aside on the way back
 * to EmuDome's folder. */
export function movedNotice(m: SavesMoved): {
  key: MessageKey
  left: number
  others: number
  setAside: boolean
} {
  return {
    key: m.custom ? 'savesFolder.done' : 'savesFolder.doneHome',
    left: m.left,
    others: m.others,
    setAside: m.setAside,
  }
}

/** Where the Dialog goes when a move or a choice did not happen: a folder that holds EmuDome
 * saves of its own offers to use them instead (nothing copied); anything else goes back to the
 * first step, its reason in the note, never to a confirmation that what changed meanwhile (the
 * saves' folder gone) could turn into another action on the same button. */
export function stepAfterFailure(e: unknown): SavesFolderStep {
  return isErrorCode(e) && e.code === 'savesMoveFolderNotEmpty'
    ? SavesFolderStep.Adopt
    : SavesFolderStep.Where
}
