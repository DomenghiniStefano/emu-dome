// Ctrl + Enter in the search: set by that key only, cleared by a press, another key, being read,
// and the palette opening (a Ctrl + Enter from before never starts the game chosen with A).
import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useStartKey } from './useStartKey'

const key = (code: string, ctrlKey = false) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, ctrlKey, bubbles: true }))

let scope = effectScope()
afterEach(() => scope.stop())

function setup(isOpen = true) {
  scope = effectScope()
  const open = ref(isOpen)
  const take = scope.run(() => useStartKey(open))
  if (!take) throw new Error('no scope')
  return { open, take }
}

describe('useStartKey', () => {
  it('Ctrl + Enter sets it, read once', () => {
    const { take } = setup()
    key('Enter', true)
    expect(take()).toBe(true)
    expect(take()).toBe(false)
  })

  it('Enter alone, another key or a press clear it', () => {
    const { take } = setup()
    key('Enter', true)
    key('Enter')
    expect(take()).toBe(false)
    key('NumpadEnter', true)
    window.dispatchEvent(new Event('pointerdown'))
    expect(take()).toBe(false)
  })

  it('the palette opening clears a Ctrl + Enter pressed before', async () => {
    const { open, take } = setup(false)
    key('Enter', true)
    open.value = true
    await nextTick()
    expect(take()).toBe(false)
  })

  it('stops listening when its scope ends', () => {
    const { take } = setup()
    scope.stop()
    key('Enter', true)
    expect(take()).toBe(false)
  })
})
