// The in-game marker on <html> that makes dialogs solid.
import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { useInGame } from './useInGame'

describe('useInGame', () => {
  it('sets data-in-game while a game is open and removes it after', async () => {
    const inGame = ref(false)
    const scope = effectScope()
    scope.run(() => useInGame(inGame))
    expect(document.documentElement.hasAttribute('data-in-game')).toBe(false)
    inGame.value = true
    await nextTick()
    expect(document.documentElement.hasAttribute('data-in-game')).toBe(true)
    inGame.value = false
    await nextTick()
    expect(document.documentElement.hasAttribute('data-in-game')).toBe(false)
    scope.stop()
  })
})
