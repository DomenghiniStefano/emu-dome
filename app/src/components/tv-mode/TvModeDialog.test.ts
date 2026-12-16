import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { config } from '@vue/test-utils'
import { dispatchNav } from '@/nav'
import { i18n } from '@/i18n'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import TvModeDialog from './TvModeDialog.vue'

const { answerTvAsk, bridge } = vi.hoisted(() => ({
  answerTvAsk: vi.fn(),
  bridge: { setMenuOpen: vi.fn(async () => {}), setPaused: vi.fn(async () => {}) },
}))
vi.mock('@/composables/useUiMode', () => ({ answerTvAsk }))
vi.mock('@/emu', () => ({ emu: bridge }))

useNavHarness()
beforeAll(() => {
  config.global.plugins = [...(config.global.plugins ?? []), i18n]
  i18n.global.locale.value = 'it'
})
afterAll(() => {
  config.global.plugins = (config.global.plugins ?? []).filter(p => p !== i18n)
})

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const button = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === text)

async function open(ask: 'connect' | 'disconnect', inGame = false) {
  answerTvAsk.mockClear()
  await scope(() => [h(TvModeDialog, { ask, inGame, menuOpen: false })])
  await settle()
}

describe('TvModeDialog', () => {
  it('connect: the High «Passa alla modalità TV» has the first focus and answers TV', async () => {
    await open('connect')
    expect(document.activeElement?.textContent?.trim()).toBe('Passa alla modalità TV')
    dispatchNav('confirm')
    expect(answerTvAsk).toHaveBeenCalledWith('tv', false)
  })

  it('B keeps things as they are; «Non chiederlo più» goes with the answer', async () => {
    await open('connect')
    document.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click()
    await nextTick()
    dispatchNav('back')
    expect(answerTvAsk).toHaveBeenCalledWith('desktop', true)
  })

  it('disconnect: «Resta in modalità TV» keeps TV, «Torna alla modalità desktop» leaves it', async () => {
    await open('disconnect')
    button('Resta in modalità TV')?.click()
    expect(answerTvAsk).toHaveBeenLastCalledWith('tv', false)
    button('Torna alla modalità desktop')?.click()
    expect(answerTvAsk).toHaveBeenLastCalledWith('desktop', false)
  })

  it('in game the game pauses while it shows and the interface has the input', async () => {
    await open('connect', true)
    expect(bridge.setMenuOpen).toHaveBeenCalledWith(true)
    expect(bridge.setPaused).toHaveBeenCalledWith(true)
  })

  it('in game Escape leaves it open and the game paused, and reaches no other listener', async () => {
    bridge.setPaused.mockClear()
    const behind = vi.fn()
    window.addEventListener('keydown', behind)
    await open('connect', true)
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
    )
    await settle()
    window.removeEventListener('keydown', behind)
    expect(answerTvAsk).not.toHaveBeenCalled()
    expect(button('Passa alla modalità TV')).toBeDefined()
    expect(bridge.setPaused).not.toHaveBeenCalledWith(false)
    expect(behind).not.toHaveBeenCalled()
  })

  it('outside the game Escape is the way out, as B', async () => {
    await open('connect')
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
    )
    await settle()
    expect(answerTvAsk).toHaveBeenCalledWith('desktop', false)
  })
})
