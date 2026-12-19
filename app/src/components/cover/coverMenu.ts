// The grouping item of a game's «…» (the library tile's GameTileMenu, the details' DetailsMenu).
// Pure.
import type { LibraryGame } from '@/emu'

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
