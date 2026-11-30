// «Rinomina» (#192): what the rename dialog sends (Rust trims it and cuts it at `NAME_MAX`). Pure.
import type { LibraryGame } from '@/emu'

/**
 * The name to send for `text` («Salva»), or null when it changes nothing: the same as the name
 * shown now. Blank sends '' (back to the ROM's title, as Rust reads it).
 */
export function nameToSend(text: string, game: Pick<LibraryGame, 'title'>): string | null {
  const name = text.trim()
  return name === game.title ? null : name
}
