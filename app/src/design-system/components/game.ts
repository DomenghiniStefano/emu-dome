// What the games' components share (Ridisegno 09: CoverTile, GameRow, ContinueCard, DetailsHero):
// their words with the game's values put in, and the line under a game's name.
import type { DsTexts } from '@/design-system/lib/texts'

/** A text with its `{key}` places filled: «Gioca: {name}» → «Gioca: Pocket Quest». */
export const named = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)

/** The line under a game's name: the console, «3 versioni» (from two), then the caller's meta
 * (time and date): «DS · 3 versioni · 40 h · 7 dic» (Kit GameRow «Com'è fatta»). */
export const gameLine = (texts: DsTexts, meta = '', versions = 0, console = ''): string =>
  [console, versions > 1 ? texts.gameVersions(versions) : '', meta].filter(Boolean).join(' · ')

/** A game only on Google Drive: its «Scarica» (`words`, named `name`), turning while `busy`;
 * while the file moves and can be stopped, `stop` takes its place. */
export interface RemoteDownload {
  name: string
  words: string
  busy?: boolean
  stop?: { name: string; words: string }
}
