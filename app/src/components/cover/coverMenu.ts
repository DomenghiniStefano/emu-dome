// What a game's «…» (CoverMenu) offers. Pure.
import type { LibraryGame } from '@/emu'

/** The actions a «…» can list; each parent picks its own. */
export type CoverMenuItem =
  | 'cover'
  | 'rename'
  | 'favourite'
  | 'hide'
  | 'group'
  /** The Settings section at «Solo questo gioco» (the game details, #120). */
  | 'settings'
  /** Button remapping (C02) at «Solo questo gioco» (the game details, #120). */
  | 'remap'

/**
 * The grouping action of a game (#192): `regroup` («Ripristina il raggruppamento automatico») on
 * a game the user separated, `separate` («Separa dal gruppo») on one in a family of versions,
 * none on any other game (alone, `library.versions` off, hidden).
 */
export function groupAction(
  game: Pick<LibraryGame, 'separated'>,
  inFamily: boolean,
): 'separate' | 'regroup' | null {
  if (game.separated) return 'regroup'
  return inFamily ? 'separate' : null
}
