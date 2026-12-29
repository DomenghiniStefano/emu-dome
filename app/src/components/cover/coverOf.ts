// A library game's picture as the design system's GameCover takes it. Pure.
import type { LibraryGame } from '@/emu'

/** What a cover shows of a game: a library game, or one known only by its title (Drive). */
export type CoverGame = Pick<LibraryGame, 'console' | 'title' | 'colour' | 'cover' | 'coverUrl'>

/** A library game's picture as the new GameCover takes it: the user's image (`src`), the ROM's
 * icon (`icon`), or neither (the generated cover on the game's colour). */
export function coverOf(g: Pick<LibraryGame, 'title' | 'colour' | 'cover' | 'coverUrl'>): {
  title: string
  color: string
  src?: string
  icon?: string
} {
  const url = g.coverUrl ?? undefined
  return {
    title: g.title,
    color: g.colour,
    src: g.cover === 'user' ? url : undefined,
    icon: g.cover === 'icon' ? url : undefined,
  }
}
