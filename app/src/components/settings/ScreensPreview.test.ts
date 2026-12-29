import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import ScreensPreview from './ScreensPreview.vue'
import type { ScreensPreviewModel } from './previewModel'

// The component's texts come through settingsModel, which reaches the bridge.
vi.mock('@/emu', () => ({ emu: {} }))

const model = (over: Partial<ScreensPreviewModel> = {}): ScreensPreviewModel => ({
  picture: 'lcd.png',
  effect: 'lcd',
  smoothing: 'light',
  integer: true,
  pick: 'lcd',
  compat: false,
  example: 'gba',
  twoScreens: false,
  game: null,
  ...over,
})
const show = (preview: ScreensPreviewModel | null) =>
  mount(ScreensPreview, {
    props: { preview },
    slots: { default: '<p id="blocks">blocks</p>' },
    global: { plugins: [i18n] },
  })

describe('ScreensPreview', () => {
  it('keeps the blocks and draws no panel with no values', () => {
    const w = show(null)
    expect(w.find('#blocks').exists()).toBe(true)
    expect(w.find('aside').exists()).toBe(false)
  })

  it('shows the picture, the preset in bold and what it does', () => {
    const w = show(model())
    expect(w.get('img').attributes('src')).toBe('lcd.png')
    const name = w.get('b').text()
    const note = w.get('[data-slot="ed-preview__note"]').text()
    expect(note.startsWith(`${name} · `)).toBe(true)
    expect(w.get('img').attributes('alt')).toContain(name)
    expect(note).toContain('GBA')
  })

  it('names the game at its level, and says why on «Compatibile»', async () => {
    const w = show(model({ game: 'Pocket Quest' }))
    expect(w.text()).toContain('Pocket Quest')
    await w.setProps({ preview: model({ compat: true, pick: 'sharp' }) })
    const note = w.get('[data-slot="ed-preview__note"]')
    expect(note.text()).not.toContain('GBA')
    expect(note.find('b').exists()).toBe(true)
  })
})
