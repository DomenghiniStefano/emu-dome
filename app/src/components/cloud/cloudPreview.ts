// The sample state behind the signed-out Cloud page's preview (#227): what the signed-in view looks
// like, drawn by the real components from this fixed state. Pure.
import type { CloudGame, CloudStatus, ConsoleId, LibraryGame } from '@/emu'

/** How many sample rows the preview holds (the page's fade cuts it where the window ends). */
export const PREVIEW_ROWS = 20

const HOUR = 3_600_000
const PLACEHOLDER_CONSOLES = ['gba', 'nds', 'gb', 'gbc', '3ds'] as const satisfies ConsoleId[]

/** The status of a device whose saves are safe on Drive: no account, no path, no transfer. */
export function previewStatus(now: number, games: number): CloudStatus {
  return {
    configured: true,
    supported: true,
    signedIn: true,
    account: null,
    quota: null,
    emudomeBytes: null,
    syncing: false,
    lastSync: now - HOUR,
    syncedGames: games,
    conflicts: [],
    pending: [],
    error: null,
    folder: { id: 'preview', name: 'EmuDome', url: '' },
    chooseFolder: false,
    opensLinks: false,
  }
}

function sampleGame(id: string, title: string, console: ConsoleId, size: number): CloudGame {
  return {
    id,
    title,
    console,
    size,
    state: 'both',
    here: true,
    onDrive: true,
    savesOnDrive: true,
    devices: [],
  }
}

/**
 * The games shown: the user's own, the last played first (hidden ones left out), then neutral
 * placeholders named for their console («Game Boy Advance») when the library has fewer than
 * `count`. `consoleName` gives a console's name; no title is ever made up.
 */
export function previewGames(
  library: readonly LibraryGame[],
  count: number,
  consoleName: (console: ConsoleId) => string,
): CloudGame[] {
  const own = library
    .filter(g => !g.hidden)
    .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || b.addedAt - a.addedAt)
    .slice(0, count)
    .map(g => sampleGame(g.id, g.title, g.console, g.size))
  const rows = [...own]
  for (let i = 0; rows.length < count; i++) {
    const console = PLACEHOLDER_CONSOLES[i % PLACEHOLDER_CONSOLES.length] ?? 'gba'
    rows.push(sampleGame(`preview:${i}`, consoleName(console), console, 4_194_304))
  }
  return rows
}
