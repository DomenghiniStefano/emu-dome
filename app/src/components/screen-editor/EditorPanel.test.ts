import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import type { CustomScreen } from '@/emu'
import EditorPanel from './EditorPanel.vue'

// The panel's imports reach the bridge; no Tauri runtime in the test.
vi.mock('@/emu', () => ({ emu: {}, frameUrl: '', backgroundUrl: () => '' }))

// #175: on a short window the panel's Annulla / Salva must stay in view, so the footer is not
// inside the part that scrolls, and only that part (the body) scrolls.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en: {} },
  missingWarn: false,
  fallbackWarn: false,
})

function mountPanel() {
  return mount(EditorPanel, {
    props: {
      screen: { id: 'top', x: 0, y: 0, w: 1, h: 0.5 } as CustomScreen,
      screenName: 'Top screen',
      names: { top: 'Top', bottom: 'Bottom' },
      front: 'top',
      twoScreens: true,
      live: false,
      consoleScope: 'DS',
      scopeName: 'DS',
      busy: false,
      canSave: true,
      keep: true,
      snap: true,
      target: 'console',
    },
    global: { plugins: [i18n] },
  })
}

describe('EditorPanel on a short window (#175)', () => {
  it('keeps the footer outside the scrolling body', () => {
    const wrapper = mountPanel()
    const body = wrapper.find('[data-slot="editor-body"]').element as HTMLElement
    const footer = wrapper.find('[data-slot="editor-footer"]').element as HTMLElement
    expect(body).toBeTruthy()
    expect(footer).toBeTruthy()
    expect(body.contains(footer)).toBe(false)
    expect(footer.querySelectorAll('button')).toHaveLength(2)
  })

  it('scrolls the body, not the whole panel', () => {
    const wrapper = mountPanel()
    const root = wrapper.element as HTMLElement
    const body = wrapper.find('[data-slot="editor-body"]').element as HTMLElement
    expect(root.className).not.toContain('overflow-y-auto')
    expect(body.className).toContain('overflow-y-auto')
    expect(body.className).toContain('min-h-legacy-0')
    expect(root.className).toContain(
      'max-h-[calc(100vh-var(--spacing-legacy-12)-var(--spacing-legacy-window-margin))]',
    )
  })
})
