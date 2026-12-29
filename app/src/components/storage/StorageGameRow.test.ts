// A game's row on «Spazio»: on the phone «Togli dal telefono» keeps its words on a line of its own
// and the size moves under the title (UX item 64); on the desktop the size keeps its column.
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { sizeLabel } from '@/i18n/labels'
import type { StorageGame } from '@/emu'
import StorageGameRow from './StorageGameRow.vue'

vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/lib/library', () => ({ library: reactive({ games: [] }) }))
const layout = vi.hoisted(() => ({ touch: false }))
vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ touchDensity: ref(layout.touch) }),
}))

const game = {
  id: 'gba:1',
  title: 'Pocket Quest',
  console: 'gba',
  size: 1e9,
  location: { kind: 'app' },
} as unknown as StorageGame

function row(touch: boolean) {
  i18n.global.locale.value = 'en'
  layout.touch = touch
  return mount(StorageGameRow, {
    props: { game, action: 'remove', busy: false, removeLabel: 'Remove from the phone' },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('StorageGameRow', () => {
  it('on the phone puts the size in the line under the title and the button below it', () => {
    const w = row(true)
    const size = sizeLabel(game.size)
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe(`GBA · On Google Drive · ${size}`)
    // No trail: the title and the sub line keep the row's whole width.
    expect(w.find('[data-slot="ed-item__trail"]').exists()).toBe(false)
    const text = w.find('[data-slot="ed-item__text"]')
    expect(text.find('button').text()).toBe('Remove from the phone')
    expect(text.find('button').attributes('aria-label')).toBe('Remove from the phone: Pocket Quest')
    w.unmount()
  })

  it('on the desktop keeps the size beside the button', () => {
    const w = row(false)
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe('GBA · On Google Drive')
    expect(w.find('[data-slot="ed-item__trail"]').text()).toContain(sizeLabel(game.size))
    w.unmount()
  })
})
