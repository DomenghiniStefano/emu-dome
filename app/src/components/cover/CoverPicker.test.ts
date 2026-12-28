import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import type { LibraryGame } from '@/emu'
import CoverPicker from './CoverPicker.vue'

const bridge = vi.hoisted(() => ({ setCover: vi.fn(), screenshots: vi.fn() }))
vi.mock('@/emu', () => ({
  emu: {
    library: {
      setCover: bridge.setCover,
      screenshots: bridge.screenshots,
      pickCoverImage: vi.fn(),
      setCoverImage: vi.fn(),
    },
  },
}))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: ref(false) }),
}))

useNavHarness()

// A game showing its ROM's icon: «Generated» applies at once.
const game = {
  id: 'gba:abc',
  title: 'Pocket Quest',
  console: 'gba',
  colour: '#2f5d8a',
  cover: 'icon',
  coverUrl: 'emu://icon.png',
  hasIcon: true,
} as unknown as LibraryGame

function show() {
  return track(
    mount(CoverPicker, {
      props: { game },
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    }),
  )
}

const dialogButton = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find(
    b => b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
  )!
const escape = () =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    }),
  )
async function pressScrim() {
  await new Promise(r => setTimeout(r, 0))
  document
    .querySelector('[data-slot="ed-scrim"]')!
    .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await flushPromises()
}
/** Chooses «Generated» and presses «Use this cover»; `setCover` answers when the test says. */
async function applyGenerated() {
  let answer: (fail?: unknown) => void = () => {}
  bridge.setCover.mockImplementationOnce(
    () => new Promise<void>((ok, ko) => (answer = fail => (fail ? ko(fail) : ok()))),
  )
  document.querySelector<HTMLElement>('[role="dialog"] [role="radio"]')!.click()
  await flushPromises()
  dialogButton('Use this cover').click()
  await flushPromises()
  return (fail?: unknown) => answer(fail)
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.screenshots.mockResolvedValue([])
})

describe('CoverPicker’s ways out', () => {
  it('a press on the scrim keeps the choice open; Esc closes it', async () => {
    const w = show()
    await flushPromises()
    await pressScrim()
    expect(w.emitted('close')).toBeUndefined()
    escape()
    await flushPromises()
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('while the cover is made B, Esc, the × and «Cancel» wait; then it closes', async () => {
    const w = show()
    await flushPromises()
    const answer = await applyGenerated()
    expect(bridge.setCover).toHaveBeenCalledWith('gba:abc', 'generated')
    dispatchNav('back')
    escape()
    dialogButton('Close').click()
    dialogButton('Cancel').click()
    await flushPromises()
    expect(w.emitted('close')).toBeUndefined()
    answer()
    await flushPromises()
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('a cover that could not be made says why, in the open choice', async () => {
    const w = show()
    await flushPromises()
    const answer = await applyGenerated()
    dispatchNav('back')
    answer({ code: 'coverInvalid', params: { reason: 'other' } })
    await flushPromises()
    expect(w.emitted('close')).toBeUndefined()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      'EmuDome can’t use this image.',
    )
  })
})
