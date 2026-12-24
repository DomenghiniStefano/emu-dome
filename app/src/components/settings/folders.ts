// «Cartelle dei giochi» (#471), pure: what each chosen folder's row shows.
import type { LibraryFolder, LibraryGame } from '@/emu'
import { gamesIn } from '@/lib/library'

/** What a folder's row is about now: its games, being searched, or why it cannot be read. */
export type FolderState = 'ok' | 'searching' | Exclude<LibraryFolder['access'], 'reachable'>

export interface FolderRow {
  path: string
  /** Its name: the folder's own (`LibraryFolder.title`, Rust's). */
  name: string
  /** The path under the name (a computer's folder; none for a picked Android folder). */
  shownPath: string | null
  games: number
  state: FolderState
}

/**
 * The rows of the folders `paths` (the setting, in its order): `folders` the library's, `games`
 * its games, `scanning` whether a search runs (every folder that can be read is searched again),
 * `unnamed` the words of a folder with no name. A folder the library has not listed yet shows no
 * path: whether it is a picked one is Rust's to say.
 */
export function folderRows(
  paths: readonly string[],
  folders: readonly LibraryFolder[],
  games: readonly Pick<LibraryGame, 'folder'>[],
  scanning: boolean,
  unnamed: string,
): FolderRow[] {
  return paths.map(path => {
    const f = folders.find(x => x.path === path)
    const access = f?.access ?? 'reachable'
    return {
      path,
      name: f?.title ?? unnamed,
      shownPath: f && !f.picked ? path : null,
      games: gamesIn(games, path),
      state: access !== 'reachable' ? access : scanning ? 'searching' : 'ok',
    }
  })
}
