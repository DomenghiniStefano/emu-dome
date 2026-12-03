// A game that cannot start (its folder or its file not reachable) asks the user what to do, in
// one dialog for the whole shell (GameUnavailableDialog): AppShell provides it and shows it, the
// library and the game details ask it in place of a toast.
import { inject, provide, readonly, ref, type InjectionKey, type Ref } from 'vue'
import type { LibraryGame } from '@/emu'

export interface GameUnavailable {
  /** The game asked about; null while the dialog is closed. */
  readonly game: Readonly<Ref<LibraryGame | null>>
  ask: (game: LibraryGame) => void
  close: () => void
}

const KEY: InjectionKey<GameUnavailable> = Symbol('gameUnavailable')

/** AppShell: the question every screen below it reaches with `useGameUnavailable`. */
export function provideGameUnavailable(): GameUnavailable {
  const game = ref<LibraryGame | null>(null)
  const question: GameUnavailable = {
    game: readonly(game) as Readonly<Ref<LibraryGame | null>>,
    ask: g => (game.value = g),
    close: () => (game.value = null),
  }
  provide(KEY, question)
  return question
}

/** The shell's question (provided by AppShell). */
export function useGameUnavailable(): GameUnavailable {
  const question = inject(KEY, null)
  if (!question) throw new Error('useGameUnavailable: none provided (AppShell provides it)')
  return question
}
