// `data-in-game` on <html> while a game is open, so a dialog over the game is drawn solid
// (tokens/colors.css): the one place the attribute is set, App.vue calls this once.
import { watchEffect, type Ref } from 'vue'

export const IN_GAME_ATTRIBUTE = 'inGame'

export function useInGame(inGame: Readonly<Ref<boolean>>) {
  watchEffect(() => {
    const root = document.documentElement
    if (inGame.value) root.dataset[IN_GAME_ATTRIBUTE] = ''
    else delete root.dataset[IN_GAME_ATTRIBUTE]
  })
}
