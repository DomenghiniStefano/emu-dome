import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import ControllerLostDialog from './ControllerLostDialog.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function open() {
  wrapper = mount(ControllerLostDialog, {
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await new Promise(r => setTimeout(r, 0))
  return wrapper
}

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === name)

describe('ControllerLostDialog', () => {
  it('says the game is paused; «Play with touch controls» has the first focus', async () => {
    const w = await open()
    expect(document.querySelector('[data-slot="ed-dialog__text"]')?.textContent?.trim()).toBe(
      'The game is paused.',
    )
    const play = button('Play with touch controls')
    expect(document.activeElement).toBe(play)
    play?.click()
    expect(w.emitted('touch')).toHaveLength(1)
    expect(w.emitted('wait')).toBeUndefined()
  })

  it('«Wait for the controller» waits', async () => {
    const w = await open()
    button('Wait for the controller')?.click()
    expect(w.emitted('wait')).toHaveLength(1)
  })

  it('B is the safe way out, «Wait», and answers once', async () => {
    const w = await open()
    dispatchNav('back')
    button('Play with touch controls')?.click()
    expect(w.emitted('wait')).toHaveLength(1)
    expect(w.emitted('touch')).toBeUndefined()
  })

  it('a press on the scrim does not answer it (over the game)', async () => {
    const w = await open()
    const play = button('Play with touch controls')
    await new Promise(r => setTimeout(r, 10))
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await new Promise(r => setTimeout(r, 0))
    expect(w.emitted('wait')).toBeUndefined()
    expect(w.emitted('touch')).toBeUndefined()
    expect(document.activeElement).toBe(play)
  })

  it('Esc over the game does not answer it', async () => {
    const w = await open()
    const play = button('Play with touch controls')
    play?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
    await new Promise(r => setTimeout(r, 0))
    expect(w.emitted('wait')).toBeUndefined()
    expect(document.activeElement).toBe(play)
  })
})
