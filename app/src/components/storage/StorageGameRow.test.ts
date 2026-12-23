// A game's row on «Spazio»: on the phone «Togli dal telefono» keeps its words and the size moves
// under the title (UX item 64); on the desktop the size keeps its column.
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { sizeLabel } from '@/i18n/labels'
import type { StorageGame } from '@/emu'
import StorageGameRow from './StorageGameRow.vue'

vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/lib/library', () => ({ library: reactive({ games: [] }) }))

const game = {
  id: 'gba:1',
  title: 'Pocket Quest',
  console: 'gba',
  size: 1e9,
  location: { kind: 'app' },
} as unknown as StorageGame

function row(touch: boolean) {
  i18n.global.locale.value = 'en'
  return mount(StorageGameRow, {
    props: { game, action: 'remove', busy: false, removeLabel: 'Remove from the phone', touch },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('StorageGameRow', () => {
  it('on the phone puts the size in the line under the title', () => {
    const w = row(true)
    const size = sizeLabel(game.size)
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe(`GBA · On Drive · ${size}`)
    expect(w.find('[data-slot="ed-item__trail"]').text()).toBe('Remove from the phone')
    w.unmount()
  })

  it('on the desktop keeps the size beside the button', () => {
    const w = row(false)
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe('GBA · On Drive')
    expect(w.find('[data-slot="ed-item__trail"]').text()).toContain(sizeLabel(game.size))
    w.unmount()
  })
})
