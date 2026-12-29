import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import LayoutConsoleChooser from './LayoutConsoleChooser.vue'
import { settle } from '@/design-system/components/navHarness'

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

async function open(editor: 'touch' | 'screens') {
  wrapper = mount(LayoutConsoleChooser, {
    props: { editor },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  return wrapper
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]

describe('LayoutConsoleChooser', () => {
  it('lists the editor’s consoles, the first focused; a row chooses it', async () => {
    const w = await open('screens')
    expect(rows().map(r => r.textContent?.trim())).toEqual(['Nintendo DS', 'Nintendo 3DS'])
    expect(document.activeElement).toBe(rows()[0])
    dispatchNav('confirm')
    expect(w.emitted('choose')).toEqual([['nds']])
  })

  it('every console with touch controls for C06', async () => {
    await open('touch')
    expect(rows()).toHaveLength(5)
  })

  it('B leaves without a console', async () => {
    const w = await open('touch')
    dispatchNav('back')
    expect(w.emitted('cancel')).toHaveLength(1)
    expect(w.emitted('choose')).toBeUndefined()
  })

  it('Esc leaves too', async () => {
    const w = await open('touch')
    rows()[0]?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
    await settle()
    expect(w.emitted('cancel')).toHaveLength(1)
  })
})
