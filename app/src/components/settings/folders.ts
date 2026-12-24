// «Cartelle dei giochi» (#471), pure: what each chosen folder's row shows.
import type { LibraryFolder, LibraryGame } from '@/emu'
import { gamesIn } from '@/lib/library'

/** What a folder's row is about now: its games, being searched, or why it cannot be read. */
export type FolderState = 'ok' | 'searching' | Exclude<LibraryFolder['access'], 'reachable'>

export interface FolderRow {
  path: string
  /** Its name: the last part of a path on disk, a picked Android folder's display name. */
  name: string
  /** The path under the name (a computer's folder; none for a picked Android folder). */
  shownPath: string | null
  games: number
  state: FolderState
}

/** The last part of a path on disk (`D:\ROM\GBA` → `GBA`; a drive's root stays itself). */
export function lastPart(path: string): string {
  const parts = path.split(/[\\/]+/).filter(p => p !== '')
  return parts.at(-1) ?? path
}

/**
 * The rows of the folders `paths` (the setting, in its order): `folders` the library's, `games`
 * its games, `scanning` whether a search runs (every folder that can be read is searched again),
 * `unnamed` the words of a folder with no name.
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
    const onDisk = !path.startsWith('content://')
    const access = f?.access ?? 'reachable'
    return {
      path,
      name: onDisk ? lastPart(path) : (f?.name ?? unnamed),
      shownPath: onDisk ? path : null,
      games: gamesIn(games, path),
      state: access !== 'reachable' ? access : scanning ? 'searching' : 'ok',
    }
  })
}
