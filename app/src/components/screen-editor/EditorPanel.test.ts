import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import type { CustomScreen } from '@/emu'
import EditorPanel from './EditorPanel.vue'

// The panel's imports reach the bridge; no Tauri runtime in the test.
vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
  frameUrl: '',
  backgroundUrl: () => '',
}))

// #175: on a short window the panel's Annulla / Salva must stay in view, so the foot is not inside
// the part that scrolls, and only that part (the body) scrolls, within the height the screen gives.
function mountPanel(live = false) {
  i18n.global.locale.value = 'it'
  return mount(EditorPanel, {
    props: {
      screen: { id: 'bottom', x: 0.3125, y: 0.5, w: 0.375, h: 0.5 } as CustomScreen,
      screenName: 'Schermo inferiore',
      names: { top: 'Superiore', bottom: 'Inferiore' },
      front: 'bottom',
      twoScreens: true,
      live,
      consoleScope: 'Giochi Nintendo DS',
      scopeName: 'Giochi Nintendo DS',
      busy: false,
      canSave: true,
      desk: true,
      keep: true,
      snap: true,
      target: 'console',
    },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
}

describe('EditorPanel on a short window (#175)', () => {
  it('keeps the foot outside the scrolling body', () => {
    const wrapper = mountPanel()
    const body = wrapper.find('[data-slot="ed-popover__body"]').element as HTMLElement
    const foot = wrapper.find('[data-slot="ed-popover__foot"]').element as HTMLElement
    expect(body.contains(foot)).toBe(false)
    expect([...foot.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual([
      'Annulla',
      'Salva',
    ])
  })

  it('scrolls the body, in the height the screen gives the panel', () => {
    const wrapper = mountPanel()
    const root = wrapper.element as HTMLElement
    const body = wrapper.find('[data-slot="ed-popover__body"]').element as HTMLElement
    expect(root.className).toContain('max-h-full')
    expect(root.className).not.toContain('overflow-auto')
    expect(body.className).toContain('overflow-auto')
    expect(body.className).toContain('min-h-0')
    expect(body.className).toContain('max-h-none')
  })
})

describe('EditorPanel (frames r07-c09)', () => {
  it('heads with the title and «Riduci», and names the chosen screen above its fields', () => {
    const wrapper = mountPanel()
    expect(wrapper.find('h2').text()).toBe('Disposizione degli schermi')
    expect(wrapper.find('[data-slot="ed-popover__head"] button').text()).toBe('Riduci')
    expect(wrapper.text()).toContain('Schermo inferiore')
    expect(wrapper.findAll('[data-slot="ed-field__label"]').map(l => l.text())).toEqual([
      'Da sinistra (%)',
      'Dall’alto (%)',
      'Larghezza (%)',
      'Altezza (%)',
    ])
  })

  it('«Si applica a» chooses over a game, and says where it goes otherwise', () => {
    expect(mountPanel(true).find('[role="radiogroup"][aria-label="Si applica a"]').exists()).toBe(
      true,
    )
    const settings = mountPanel(false)
    expect(settings.find('[role="radiogroup"][aria-label="Si applica a"]').exists()).toBe(false)
    expect(settings.text()).toContain('Giochi Nintendo DS')
  })
})
