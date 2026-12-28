import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { Gamepad2, Settings } from '@lucide/vue'
import { dispatchNav, useNavScope } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import CommandPalette from './CommandPalette.vue'
import {
  PaletteGroup,
  type PaletteItem,
  drawnOrder,
  markParts,
  nextEnabled,
} from './commandPalette'

// The scopes' options as registered, so a test can read whether a step was taken (`own`'s answer:
// false lets the step go on, nav.ts item 36).
const scopes = vi.hoisted(() => [] as { own?: (a: string) => boolean | void }[])
vi.mock('@/nav', async importOriginal => {
  const nav = await importOriginal<typeof import('@/nav')>()
  return {
    ...nav,
    useNavScope: (...args: Parameters<typeof nav.useNavScope>) => {
      scopes.push(args[1] as (typeof scopes)[number])
      return nav.useNavScope(...args)
    },
  }
})
/** The palette panel's own step handler (the last scope with one). */
const paletteOwn = () => [...scopes].reverse().find(s => s.own)?.own

useNavHarness()
afterEach(() => {
  document.documentElement.removeAttribute('data-layout')
  delete document.documentElement.dataset.density
  vi.useRealTimers()
})

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const ITEMS: PaletteItem[] = [
  { id: 's', group: PaletteGroup.Settings, title: 'Impostazioni di Pocket Quest', icon: Settings },
  { id: 'g1', group: PaletteGroup.Games, title: 'Pocket Quest Advance', sub: 'Game Boy Advance' },
  { id: 'g2', group: PaletteGroup.Games, title: 'Pocket Quest DX', sub: 'Game Boy Color' },
  { id: 'a', group: PaletteGroup.Actions, title: 'Riprendi Pocket Quest', icon: Gamepad2 },
]

describe('commandPalette', () => {
  it('draws the groups in the order Games, Actions, Settings', () => {
    expect(drawnOrder(ITEMS).map(i => i.id)).toEqual(['g1', 'g2', 'a', 's'])
  })
  it('marks the found part, case ignored', () => {
    expect(markParts('Pocket Quest DX', 'quest')).toEqual([
      { text: 'Pocket ', mark: false },
      { text: 'Quest', mark: true },
      { text: ' DX', mark: false },
    ])
    expect(markParts('Pocket', '')).toEqual([{ text: 'Pocket', mark: false }])
  })
})

function palette(items: PaletteItem[] = ITEMS) {
  const open = ref(true)
  const query = ref('Pocket')
  const opened = vi.fn()
  const screenBack = vi.fn()
  track(
    mount(
      defineComponent({
        setup() {
          const root = ref<HTMLElement | null>(null)
          useNavScope(root, { back: screenBack })
          return () =>
            h('main', { ref: root }, [
              h('button', 'Page'),
              h(CommandPalette, {
                items,
                open: open.value,
                'onUpdate:open': (v: boolean) => (open.value = v),
                query: query.value,
                'onUpdate:query': (v: string) => (query.value = v),
                onOpenItem: opened,
              }),
            ])
        },
      }),
      { attachTo: document.body },
    ),
  )
  return { open, query, opened, screenBack }
}
const field = () => document.querySelector<HTMLInputElement>('[role="combobox"]')
const selected = () =>
  document.querySelector('[role="option"][aria-selected="true"]')?.textContent ?? ''

describe('CommandPalette', () => {
  it('a dialog named «Search», the field focused, the first result active', async () => {
    palette()
    await settle()
    const named = document.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby') ?? ''
    expect(document.getElementById(named)?.textContent).toBe('Search')
    expect(document.activeElement).toBe(field())
    expect(selected()).toContain('Pocket Quest Advance')
    expect(field()?.getAttribute('aria-activedescendant')).toBe(
      document.querySelector('[role="option"][aria-selected="true"]')?.id,
    )
    expect(document.querySelector('mark')?.textContent).toBe('Pocket')
    const labels = [...document.querySelectorAll('[data-slot="ed-group-label"]')].map(el =>
      el.textContent?.trim(),
    )
    expect(labels).toEqual(['Games', 'Actions', 'Settings'])
  })

  it('the arrows and the d-pad move the active result, the focus stays in the field; Enter opens it', async () => {
    const { opened } = palette()
    await settle()
    field()?.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true }),
    )
    await settle()
    dispatchNav('down')
    await settle()
    expect(selected()).toContain('Riprendi')
    dispatchNav('up')
    await settle()
    expect(selected()).toContain('Pocket Quest DX')
    expect(document.activeElement).toBe(field())
    await settle()
    field()?.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }),
    )
    await settle()
    expect(opened).toHaveBeenCalledWith(ITEMS[2])
  })

  it('B closes the search, never the screen behind', async () => {
    const { open, screenBack } = palette()
    await settle()
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
    expect(screenBack).not.toHaveBeenCalled()
  })

  it('no results: the bold line with the query, what can be searched, only Esc in the keys', async () => {
    palette([])
    await settle()
    // Ridisegno 2 · 02: the compact empty state, its title and text.
    const empty = document.querySelector('[data-slot="ed-empty"]')
    expect(empty?.hasAttribute('data-compact')).toBe(true)
    expect(empty?.querySelector('[data-slot="ed-empty__title"]')?.textContent?.trim()).toBe(
      'No results for «Pocket»',
    )
    expect(empty?.querySelector('[data-slot="ed-empty__text"]')?.textContent).toBe(
      'Search for the name of a game, a setting or an action.',
    )
    expect(document.querySelectorAll('[data-slot="ed-hint"]')).toHaveLength(1)
  })

  it('says the number of results once the typing stops', async () => {
    vi.useFakeTimers()
    const { query } = palette()
    await settle()
    query.value = 'Pocket Q'
    await settle()
    const status = () => document.querySelector('[role="status"]')?.textContent
    expect(status()).toBe('')
    vi.advanceTimersByTime(700)
    await settle()
    expect(status()).toBe('4 results')
  })

  it('TV: the keyboard owns the d-pad and A; B puts it away, then B closes', async () => {
    document.documentElement.setAttribute('data-layout', 'tv')
    const { open, opened } = palette()
    await settle()
    field()?.focus()
    await settle()
    dispatchNav('down')
    await settle()
    dispatchNav('confirm')
    await settle()
    expect(opened).not.toHaveBeenCalled()
    expect(selected()).toContain('Pocket Quest Advance')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(true)
    const list = document.querySelector('[role="listbox"]')
    expect(document.activeElement).toBe(list)
    dispatchNav('down')
    await settle()
    expect(list?.getAttribute('aria-activedescendant')).toBe(
      document.querySelector('[role="option"][aria-selected="true"]')?.id,
    )
    dispatchNav('confirm')
    await settle()
    expect(opened).toHaveBeenCalledWith(ITEMS[2])
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
  })

  it('TV: the keyboard’s «Search» key (Enter) puts it away, the first result active', async () => {
    document.documentElement.setAttribute('data-layout', 'tv')
    const { opened } = palette()
    await settle()
    field()?.focus()
    await settle()
    field()?.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }),
    )
    await settle()
    expect(opened).not.toHaveBeenCalled()
    expect(document.activeElement?.getAttribute('role')).toBe('listbox')
    dispatchNav('up')
    await settle()
    expect(document.activeElement).toBe(field())
    await settle()
  })

  it('at the first and the last result up / down are not taken: the step goes on', async () => {
    palette()
    await settle()
    const own = paletteOwn()
    expect(own?.('up')).toBe(false)
    expect(selected()).toContain('Pocket Quest Advance')
    for (let i = 0; i < 3; i++) expect(own?.('down')).toBe(true)
    await settle()
    expect(selected()).toContain('Impostazioni di Pocket Quest')
    expect(own?.('down')).toBe(false)
    expect(own?.('up')).toBe(true)
  })

  it('no results: up and down are not taken', async () => {
    palette([])
    await settle()
    const own = paletteOwn()
    expect(own?.('up')).toBe(false)
    expect(own?.('down')).toBe(false)
  })

  it('TV, no results: B puts the keyboard away onto the panel; up brings it back; B then closes', async () => {
    document.documentElement.setAttribute('data-layout', 'tv')
    const { open } = palette([])
    await settle()
    field()?.focus()
    await settle()
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(true)
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-palette')
    // Away: A does nothing, up goes back to the field and the keyboard owns the d-pad again.
    dispatchNav('up')
    await settle()
    expect(document.activeElement).toBe(field())
    dispatchNav('back')
    await settle()
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-palette')
    dispatchNav('back')
    await settle()
    expect(open.value).toBe(false)
  })

  it('TV: Esc on a keyboard is B: the system keyboard goes away first, then the search closes', async () => {
    document.documentElement.setAttribute('data-layout', 'tv')
    const { open } = palette()
    await settle()
    field()?.focus()
    await settle()
    // Cancelable, as a real key press is (Reka closes unless the handler prevents it).
    const esc = () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', {
          code: 'Escape',
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      )
    esc()
    await settle()
    expect(open.value).toBe(true)
    expect(document.activeElement?.getAttribute('role')).toBe('listbox')
    esc()
    await settle()
    expect(open.value).toBe(false)
  })

  // Ridisegno 27: unavailable results, the near misses, an action's keys.
  const WITH_OFF: PaletteItem[] = [
    {
      id: 'g1',
      group: PaletteGroup.Games,
      title: 'Pocket Quest',
      sub: 'Playing now',
      disabled: true,
    },
    { id: 'g2', group: PaletteGroup.Games, title: 'Pocket Quest DX' },
    { id: 'a1', group: PaletteGroup.Actions, title: 'Pocket swap', disabled: true },
    { id: 'a2', group: PaletteGroup.Actions, title: 'Pocket save', keys: ['L3', 'R'] },
  ]

  it('an unavailable result is never active: the first one that can be chosen is, the arrows skip it', async () => {
    const { opened } = palette(WITH_OFF)
    await settle()
    expect(selected()).toBe('Pocket Quest DX')
    const own = paletteOwn()
    expect(own?.('up')).toBe(false)
    expect(own?.('down')).toBe(true)
    await settle()
    expect(selected()).toContain('Pocket save')
    expect(own?.('down')).toBe(false)
    expect(own?.('up')).toBe(true)
    await settle()
    expect(selected()).toBe('Pocket Quest DX')
    // A press on an unavailable one opens nothing; it says why in its line.
    const off = [...document.querySelectorAll<HTMLElement>('[role="option"]')][0]
    expect(off?.getAttribute('aria-disabled')).toBe('true')
    off?.click()
    expect(opened).not.toHaveBeenCalled()
    expect(off?.textContent).toContain('Playing now')
  })

  it('an action’s shortcut shows as keys at its end', async () => {
    palette(WITH_OFF)
    await settle()
    const keys = [...document.querySelectorAll('[role="option"] kbd')].map(k => k.textContent)
    expect(keys).toEqual(['L3', 'R'])
  })

  it('nothing found with near misses: the empty text above, then «Did you mean», the first one active', async () => {
    const { opened } = palette([
      { id: 's', group: PaletteGroup.Suggestions, title: 'Vertical sync', sub: 'Video' },
    ])
    await settle()
    const empty = document.querySelector('[data-slot="ed-empty"]')
    expect(empty?.textContent).toContain('No results for «Pocket»')
    expect(empty?.compareDocumentPosition(document.querySelector('[role="listbox"]') as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(document.querySelector('[data-slot="ed-group-label"]')?.textContent?.trim()).toBe(
      'Did you mean',
    )
    expect(selected()).toContain('Vertical sync')
    dispatchNav('confirm')
    await settle()
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('nextEnabled finds the next result that can be chosen, either way', () => {
    expect(nextEnabled(WITH_OFF, 0, 1)).toBe(1)
    expect(nextEnabled(WITH_OFF, 2, 1)).toBe(3)
    expect(nextEnabled(WITH_OFF, 2, -1)).toBe(1)
    expect(nextEnabled(WITH_OFF, 0, -1)).toBe(-1)
  })

  it('desktop: Esc closes at once', async () => {
    const { open } = palette()
    await settle()
    field()?.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }),
    )
    await settle()
    expect(open.value).toBe(false)
  })

  it('Ridisegno 2 · 02: on the phone its way out is the tonal way back, «Close the search», and it closes', async () => {
    document.documentElement.dataset.density = 'touch'
    const { open } = palette()
    await settle()
    const out = document.querySelector<HTMLElement>(
      '[data-slot="ed-palette__top"] > [data-slot="ed-appbar__back"]',
    )!
    expect(out.getAttribute('aria-label')).toBe('Close the search')
    expect(out.querySelector('.lucide-arrow-left')).not.toBeNull()
    out.click()
    await settle()
    expect(open.value).toBe(false)
  })

  it('Ridisegno 2 · 02: the phone draws the field as a pill and the results edge to edge', async () => {
    palette()
    await settle()
    const field = document.querySelector('[data-slot="ed-palette__top"] [data-slot="ed-input"]')!
    expect(field.className).toContain('touch:rounded-full')
    expect(field.className).toContain('palette-field')
    const results = document.querySelector('[data-slot="ed-palette__results"]')!
    expect(results.className).toContain('results-touch')
    expect(document.querySelector('[data-slot="ed-palette"]')!.className).toContain('touch:bg-bg')
  })

  it('Ridisegno 2 · 02: the empty state takes an illustration above its title', async () => {
    const open = ref(true)
    track(
      mount(CommandPalette, {
        attachTo: document.body,
        props: { items: [], open: open.value, query: 'Pocket' },
        slots: { empty: () => h('i', { 'data-test': 'illo' }) },
      }),
    )
    await settle()
    const illo = document.querySelector('[data-slot="ed-empty__illo"] [data-test="illo"]')
    expect(illo).not.toBeNull()
    expect(
      illo!.compareDocumentPosition(document.querySelector('[data-slot="ed-empty__title"]')!),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it.each([
    ['', 'Search games, actions and settings'],
    ['touch', 'Search games and settings'],
  ])(
    'Ridisegno 2 · 14: the field’s words (density «%s»), its name always the whole one',
    async (density, words) => {
      if (density) document.documentElement.dataset.density = density
      palette()
      await settle()
      expect(field()?.placeholder).toBe(words)
      expect(field()?.getAttribute('aria-label')).toBe('Search games, actions and settings')
    },
  )
})
