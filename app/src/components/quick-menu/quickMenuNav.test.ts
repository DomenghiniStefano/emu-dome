// The quick menu with the app's navigation: what it draws outside its panel is in its reach too.
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { place, track, useNavHarness } from '@/design-system/components/navHarness'
import { i18n } from '@/i18n'
import { dispatchNav } from '@/nav'
import type { EmuEvent } from '@/emu'
import QuickMenu from './QuickMenu.vue'

const bridge = vi.hoisted(() => ({ emit: (() => {}) as (e: unknown) => void }))
vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  LAST_SLOT: 10,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {
    onEvent: (cb: (e: unknown) => void) => {
      bridge.emit = cb
      return Promise.resolve(() => {})
    },
    listSlots: () => Promise.resolve([]),
    undoSave: () => Promise.resolve(),
    cheats: { get: () => Promise.resolve({ supported: false, cheats: [] }) },
    controls: { bindings: () => Promise.resolve({ combos: [], modifier: null }) },
    settings: {
      page: () => Promise.resolve({ rows: [] }),
      schema: () => Promise.resolve({ entries: [], groups: [], sections: [] }),
      onChanged: () => Promise.resolve(() => {}),
      set: () => Promise.resolve(),
    },
  },
}))

useNavHarness()

const menuProps = {
  game: { id: 'g', consoleId: 'gba', title: 'Quest', stateLoadBlock: null },
  speed: { kind: 'factor', value: 1 },
  currentSlot: 1,
  undoLoadSlot: null,
  muted: false,
  fullscreen: false,
  screens: null,
  rewindSeconds: 0,
} as never

describe('the quick menu and its outcomes', () => {
  it('reaches the save’s «Annulla», over the menu’s edge, with the d-pad', async () => {
    track(
      mount(
        defineComponent({
          setup() {
            provideToasts(createToasts())
            return () => h(QuickMenu, menuProps)
          },
        }),
        {
          global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
          attachTo: document.body,
        },
      ),
    )
    await flushPromises()
    const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button')]
    const named = (word: RegExp) => buttons().find(b => word.test(b.textContent ?? ''))
    named(/^\s*Save/)?.click()
    bridge.emit({ type: 'stateSaved', slot: 1 } as EmuEvent)
    await flushPromises()
    const undo = document.querySelector<HTMLElement>('[data-slot^="ed-snackbar"] button')
    expect(undo).not.toBeNull()
    expect(undo?.closest('[data-qm-game-room]')).not.toBeNull()

    // Everything far away but «Riprendi» and, to its left, the Snackbar's button.
    for (const b of buttons()) place(b, 1000, 1000)
    const resume = document.querySelector<HTMLElement>('[data-nav-initial]')
    if (!undo || !resume) throw new Error('no controls')
    place(resume, 200, 100)
    place(undo, 0, 100)
    resume.focus()
    dispatchNav('left')
    expect(document.activeElement).toBe(undo)
    dispatchNav('right')
    expect(document.activeElement).toBe(resume)
  })
})

describe('the quick menu’s pages', () => {
  it('draws the slots page with no duplicate key warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      track(
        mount(
          defineComponent({
            setup() {
              provideToasts(createToasts())
              return () => h(QuickMenu, menuProps)
            },
          }),
          {
            global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
            attachTo: document.body,
          },
        ),
      )
      await flushPromises()
      const row = [...document.querySelectorAll<HTMLElement>('button')].find(b =>
        b.textContent?.includes(i18n.global.t('qm.allSlots')),
      )
      expect(row).toBeDefined()
      row?.click()
      await flushPromises()
      // The page did open: else there is nothing to warn about.
      const page = document.querySelector('[role="dialog"]')?.getAttribute('aria-label')
      expect(page).toContain(i18n.global.t('qm.allSlots'))
      expect(warn.mock.calls.flat().join(' ')).not.toContain('Duplicate keys')
    } finally {
      warn.mockRestore()
    }
  })
})
