// What the games' components share (Ridisegno 09: CoverTile, GameRow, ContinueCard, DetailsHero):
// their words with the game's values put in, and the line under a game's name.
import type { DsTexts } from '@/design-system/lib/texts'

/** A text with its `{key}` places filled: «Gioca: {name}» → «Gioca: Pocket Quest». */
export const named = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)

/** The line under a game's name: «3 versioni» (from two) before the caller's meta. */
export const gameLine = (texts: DsTexts, meta: string, versions = 0): string =>
  [versions > 1 ? texts.gameVersions(versions) : '', meta].filter(Boolean).join(' · ')
