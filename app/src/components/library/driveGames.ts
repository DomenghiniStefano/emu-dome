// The games only on Google Drive as the Library shows them (package SCHERMATE.md 02, E02; a02-004,
// 012, 022): from the Cloud's shared list joined with the library (cloudGames.ts), never another
// read. Pure.
import type { CloudGame, LibraryGame } from '@/emu'
import { withLibrary } from '@/components/cloud/cloudGames'
import type { RemoteDownload } from '@/design-system/components/game'
import { fold } from '@/lib/settingsModel'

/** The games whose file is on Drive and not on this device, by title. */
export function driveOnly(games: readonly CloudGame[], library: readonly LibraryGame[]) {
  return withLibrary(games, library)
    .filter(g => g.onDrive && !g.here)
    .sort((a, b) => fold(a.title).localeCompare(fold(b.title), 'en'))
}

/** A Drive-only game as a tile of the grid: the library's entry when it keeps one (its cover, play
 * time and flags), else one made from Drive's row, never played. `available`: its «Scarica» can
 * take the focus. */
export function driveTile(g: CloudGame, own: LibraryGame | undefined): LibraryGame {
  if (own) return { ...own, available: true }
  return {
    id: g.id,
    console: g.console,
    title: g.title,
    path: '',
    folder: null,
    size: g.size,
    available: true,
    playTimeSecs: 0,
    lastPlayed: null,
    playHereSecs: 0,
    playElsewhere: [],
    addedAt: 0,
    cover: 'generated',
    coverUrl: null,
    hasIcon: false,
    colour: '',
    favourite: false,
    hidden: false,
    lastStateThumbUrl: null,
    renamed: false,
    romTitle: g.title,
    code: null,
    version: null,
    region: null,
    core: '',
    separated: false,
  }
}

/** What a Drive-only tile shows: its size, «Scarica», its file moving, and whether it has «…». */
export interface DriveTileState {
  size: string
  download: RemoteDownload
  share: number | null | undefined
  menu: boolean
}
