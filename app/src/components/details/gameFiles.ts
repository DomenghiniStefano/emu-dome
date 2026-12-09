// L10 File e informazioni: what the tab says about a game's cover and file. Pure: the
// translations come in as `t`.
import type { LibraryFolder, LibraryGame, SettingDevice } from '@/emu'
import type { Translator } from '@/i18n/message'
import { backendKey } from '@/i18n/typed'

/** One line of «File del gioco»: a label and its value; `mono` for an identity in hex. */
export interface GameFact {
  label: string
  value: string
  mono?: boolean
}

/** What the cover is made of, under «Copertina». */
export function coverDescription(game: LibraryGame, t: Translator['t']): string {
  switch (game.cover) {
    case 'generated':
      return t('library.cover.generatedDesc')
    case 'icon':
      return t('library.cover.icon')
    case 'user':
      return t('library.cover.user')
  }
}

/** Where the file is: on this phone or on this computer. */
export function deviceLine(device: SettingDevice | null | undefined, t: Translator['t']): string {
  return t(device === 'phone' ? 'details.files.onPhone' : 'details.files.onComputer')
}

/** The game file is an Android document (a `content://` URI), never shown as it is (#239). */
export function isDocument(game: Pick<LibraryGame, 'path'>): boolean {
  return game.path.startsWith('content://')
}

/**
 * The folder a document game was picked from, as Android shows it: its display name (`unnamed`
 * while the provider has not told it). None for a game added as a file (no folder), and for a game
 * of a path (the desktop shows the path itself).
 */
export function documentFolder(
  game: Pick<LibraryGame, 'path' | 'folder'>,
  folders: LibraryFolder[],
  unnamed: string,
): string | null {
  if (!isDocument(game) || game.folder === null) return null
  return folders.find(f => f.path === game.folder)?.name ?? unnamed
}

/**
 * The play time once played: every device's total, then, when another device played it too,
 * this device's share and each other device's (Trello #185). `time` formats seconds.
 */
export function playFacts(
  game: LibraryGame,
  t: Translator['t'],
  time: (secs: number) => string,
): GameFact[] {
  if (game.lastPlayed === null) return []
  const total = { label: t('details.files.playTime'), value: time(game.playTimeSecs) }
  if (game.playElsewhere.length === 0) return [total]
  return [
    total,
    { label: t('details.files.playHere'), value: time(game.playHereSecs) },
    ...game.playElsewhere.map(e => ({
      label: t('details.files.playOn', { device: e.device }),
      value: time(e.playTimeSecs),
    })),
  ]
}

/**
 * Region, version and game code when the header has them, then the identity (the SHA-1 of a
 * GB, GBC, GBA or NDS game; the title ID of a 3DS game) and the emulation engine.
 */
export function gameFacts(game: LibraryGame, t: Translator['t']): GameFact[] {
  const is3ds = game.console === '3ds'
  // The hex part of the id: a SHA-1, or the 3DS title ID and version.
  const idHex = game.id.slice(game.id.indexOf(':') + 1)
  const facts: GameFact[] = []
  if (game.region)
    facts.push({ label: t('details.files.region'), value: t(`details.region.${game.region}`) })
  if (game.version !== null)
    facts.push({
      label: t('details.files.version'),
      // Header revision: 0 is the first release (1.0). The 3DS remaster version is a number.
      value: is3ds ? String(game.version) : `1.${game.version}`,
    })
  // A GB / GBC game has no code of its own: Rust's is made from the header to group versions.
  const hasOwnCode = game.console !== 'gb' && game.console !== 'gbc'
  if (game.code && hasOwnCode) facts.push({ label: t('details.files.code'), value: game.code })
  facts.push({
    label: t(is3ds ? 'details.files.titleId' : 'details.files.hash'),
    value: is3ds ? idHex.slice(0, 16).toUpperCase() : idHex,
    mono: true,
  })
  facts.push({
    label: t('details.files.engine'),
    value: t(backendKey(`details.files.core.${game.core}`)),
  })
  return facts
}
