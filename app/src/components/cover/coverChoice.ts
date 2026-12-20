// L12 «Scegli la copertina»'s choices (Trello #85; Screens r03 L12): «Generata», the ROM's icon
// (only when the ROM has one), the user's image the game shows now, then each of this game's
// screenshots, newest first. Generated and icon apply at once; the image shown now is kept; a
// screenshot goes on to «Adatta la copertina». One's own new image is the ImagePick's «Scegli
// un'immagine…», not a choice. Pure.
import type { GameScreenshot, LibraryGame } from '@/emu'
import { coverKinds } from '@/components/library/libraryView'

const SHOT = 'shot:'

/** One option of the ImagePick: a cover kind, or a screenshot by its name. */
export type CoverChoice = 'generated' | 'icon' | 'user' | `${typeof SHOT}${string}`

export const shotChoice = (name: string): CoverChoice => `${SHOT}${name}`

export function coverChoices(
  game: Pick<LibraryGame, 'hasIcon' | 'cover'>,
  shots: readonly Pick<GameScreenshot, 'name'>[],
): CoverChoice[] {
  const kinds = coverKinds(game).filter(k => k !== 'user' || game.cover === 'user')
  return [...kinds, ...shots.map(s => shotChoice(s.name))]
}

/** What «Usa questa copertina» does with a choice. */
export type ChoiceNext =
  { kind: 'apply'; cover: 'generated' | 'icon' } | { kind: 'keep' } | { kind: 'crop'; shot: string }

export function choiceNext(choice: CoverChoice): ChoiceNext {
  if (choice === 'generated' || choice === 'icon') return { kind: 'apply', cover: choice }
  if (choice === 'user') return { kind: 'keep' }
  return { kind: 'crop', shot: choice.slice(SHOT.length) }
}
