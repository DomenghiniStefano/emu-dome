import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav, useNavScope } from '@/nav'
import { useNavHarness } from '@/design-system/components/navHarness'
import { forgetResults, rememberResults, searchState } from '@/components/search/useSearch'
import OpeningLayoutRow from './OpeningLayoutRow.vue'
import ScreensPreview from './ScreensPreview.vue'
import { settingsSearch } from './settingsSearch'
import SettingsView from './SettingsView.vue'
import { tvSettingsKeys } from './tvSettingsKeys'

useNavHarness()

const entry = (key: string, page: string): SettingEntry =>
  ({
    key,
    page,
    kind: { type: 'toggle' },
    default: false,
    levels: ['default', 'global'],
    perDevice: false,
    platform: 'all',
    phase: 0,
    hiddenOptions: [],
    synonyms: [],
    mostUsed: false,
    needsNativeVideo: false,
    wired: true,
    unsupportedConsoles: [],
    consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  }) as unknown as SettingEntry

const SCHEMA = {
  device: 'phone',
  currentPhase: 1,
  pages: ['video', 'audio', 'speed', 'online', 'about', 'library', 'saves', 'screens'],
  groups: [
    // The untitled first group: «Impostazioni più usate» after its pages (none here).
    { id: 'top', pages: [], untitled: true, folded: false },
    {
      id: 'game',
      pages: ['video', 'audio', 'speed', 'online', 'about', 'library', 'saves', 'screens'],
      untitled: false,
      folded: false,
    },
  ],
  sections: [
    { page: 'screens', id: 'screens', keys: ['screens.cycle', 'screens.custom'], untitled: true },
    { page: 'video', id: 'screen', keys: ['video.fps', 'video.surround'], untitled: false },
    // `audio.out`: a computer's row, left out on the phone.
    { page: 'audio', id: 'audio', keys: ['audio.ff', 'audio.out'], untitled: true },
    { page: 'saves', id: 'folder', keys: ['saves.savedir'], untitled: false },
    { page: 'speed', id: 'speed', keys: ['speed.spstart'], untitled: true },
    // Named like its page, and its title drawn: the catalogue's flag decides, not the names.
    { page: 'online', id: 'online', keys: ['online.wfc'], untitled: false },
    { page: 'about', id: 'about', keys: ['about.news', 'about.lic'], untitled: true },
    {
      page: 'library',
      id: 'folders',
      keys: ['library.folders', 'library.watch'],
      untitled: false,
    },
  ],
  entries: [
    {
      ...entry('screens.cycle', 'screens'),
      kind: { type: 'multi', options: ['auto', 'custom'] },
      default: ['auto'],
    },
    {
      ...entry('screens.custom', 'screens'),
      kind: { type: 'action', style: 'button' },
      default: [],
    },
    entry('video.fps', 'video'),
    // Choice cards: ◀ ▶ move between them (TV's keys' bar does not say «Cambia» there).
    {
      ...entry('video.surround', 'video'),
      kind: { type: 'choice', style: 'cards', options: ['black', 'cover', 'blur'] },
      default: 'black',
    },
    entry('audio.ff', 'audio'),
    { ...entry('audio.out', 'audio'), platform: 'desktop' },
    // Still to come: its Badge alone, nothing to press.
    { ...entry('saves.savedir', 'saves'), kind: { type: 'action', style: 'button' }, wired: false },
    entry('speed.spstart', 'speed'),
    entry('online.wfc', 'online'),
    ...['about.news', 'about.lic'].map(key => ({
      ...entry(key, 'about'),
      kind: { type: 'action', style: 'link' },
    })),
    { ...entry('library.folders', 'library'), kind: { type: 'folders' }, default: [] },
    entry('library.watch', 'library'),
  ],
} as unknown as SettingsSchema

const bridge = vi.hoisted(() => ({
  set: vi.fn(() => Promise.resolve()),
  reset: vi.fn(() => Promise.resolve()),
  /** The stored rows of «Libreria». */
  rows: [] as { key: string; value: unknown; source: string; changed: boolean }[],
  /** The stored rows of «Schermi e immagine». */
  screens: [] as { key: string; value: unknown; source: string; changed: boolean }[],
  changed: [] as ((e: { key: string }) => void)[],
}))
vi.mock('@/emu', () => ({
  emu: {
    about: { licences: () => Promise.resolve([]), news: () => Promise.resolve([]) },
    appVersion: () => Promise.resolve('0.0.1'),
    settings: {
      schema: () => Promise.resolve(SCHEMA),
      page: (page: string) =>
        Promise.resolve(
          page === 'library' ? bridge.rows : page === 'screens' ? bridge.screens : [],
        ),
      recent: () => Promise.resolve([]),
      set: bridge.set,
      reset: bridge.reset,
      gameScope: () => Promise.resolve(null),
      onChanged: (cb: (e: { key: string }) => void) => {
        bridge.changed.push(cb)
        return Promise.resolve(() => {})
      },
    },
    library: {},
  },
}))
// The device and the TV layout, as each test sets them before it mounts the view.
const layout = vi.hoisted(() => ({ phone: true, tv: false }))
vi.mock('@/composables/useDeviceLayout', async importOriginal => {
  const { computed } = await import('vue')
  return {
    ...(await importOriginal<object>()),
    useDeviceLayout: () => ({
      touchDensity: computed(() => layout.phone),
      device: computed(() => (layout.phone ? 'phone' : 'desktop')),
    }),
  }
})
vi.mock('@/composables/useUiMode', async importOriginal => ({
  ...(await importOriginal<object>()),
  uiMode: {
    get tv() {
      return layout.tv
    },
    pad: null,
    ask: null,
    confirm: 'right',
  },
}))
// «Controller e tastiera»: a page that draws a row of its own, as ControlsSticks does, and on the
// phone its way back (`settingsBack`, ControlsView's hero link) that says `leave`.
vi.mock('@/components/controls/ControlsView.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: { settingsBack: { type: Boolean, default: false }, arrival: { default: null } },
      emits: ['leave'],
      setup:
        (props, { emit }) =>
        () =>
          h('div', { 'data-setting-key': 'video.fps' }, [
            props.settingsBack
              ? h('button', { id: 'controls-back', onClick: () => emit('leave') }, 'Back')
              : null,
            h('button', { id: 'hosted' }, 'Own row'),
          ]),
    }),
  }
})

function show(props: Record<string, unknown> = {}) {
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return () => h(SettingsView, { game: null, ...props })
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
  return w
}

/** As the shell holds it: one nav scope around the section and `outside` (a control of the shell,
 * as the top bar's search), so a step searching that scope can land on it. */
function showInShell(outside: HTMLElement) {
  return mount(
    defineComponent(() => {
      provideToasts(createToasts())
      const shell = ref<HTMLElement | null>(null)
      useNavScope(shell)
      return () =>
        h('div', { ref: shell }, [
          h('div', { ref: (el: unknown) => el instanceof HTMLElement && el.append(outside) }),
          h(SettingsView, { game: null }),
        ])
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
}

/** The desk's or TV's column: picks the category of `page` (TV opens on «Impostazioni più usate»). */
async function openTvCategory(page: string) {
  ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
    .find(el => el.textContent?.includes(i18n.global.t(`settings.pages.${page}.name`)))!
    .click()
  await flushPromises()
  await nextTick()
}

const rect = (x: number, y: number) =>
  ({
    left: x,
    right: x + 40,
    top: y,
    bottom: y + 20,
    width: 40,
    height: 20,
    x,
    y,
    toJSON: () => ({}),
  }) as DOMRect

beforeEach(() => {
  i18n.global.locale.value = 'en'
  layout.phone = true
  layout.tv = false
  bridge.set.mockClear()
  bridge.reset.mockClear()
  bridge.changed.length = 0
  bridge.screens = []
  bridge.rows = [
    { key: 'library.folders', value: ['C:/Games'], source: 'global', changed: true },
    { key: 'library.watch', value: true, source: 'global', changed: true },
  ]
})
afterEach(() => {
  forgetResults()
  searchState.open = false
  searchState.query = ''
  delete document.documentElement.dataset.layout
  document.body.innerHTML = ''
})

describe('SettingsView', () => {
  it('on the phone, a page picked from the list takes the focus (its way back)', async () => {
    const w = show()
    await flushPromises()
    const item = [...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')].find(el =>
      el.textContent?.includes(i18n.global.t('settings.pages.audio.name')),
    )!
    item.focus()
    item.click()
    await flushPromises()
    await nextTick()
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-appbar__back')
    expect(document.activeElement?.getAttribute('aria-label')).toBe(i18n.global.t('ds.appbar.back'))
    w.unmount()
  })

  it('on the phone, back from a page the list is where it was, on that page’s row', async () => {
    const w = show()
    await flushPromises()
    // jsdom keeps no scroll: the phone's scrolling column remembers what it is given.
    const main = document.querySelector<HTMLElement>('main')!
    let top = 0
    Object.defineProperty(main, 'scrollTop', {
      get: () => top,
      set: (v: number) => (top = v),
      configurable: true,
    })
    main.scrollTo = (o?: ScrollToOptions | number) => {
      if (typeof o === 'object') top = o.top ?? top
    }
    top = 340
    const audio = () =>
      [...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')].find(el =>
        el.textContent?.includes(i18n.global.t('settings.pages.audio.name')),
      )
    audio()!.click()
    await flushPromises()
    await nextTick()
    expect(top).toBe(0)
    // The page column leaves as the pop's `absolute` element: no position of its own beats it.
    const column = main.firstElementChild!.lastElementChild!
    expect(column.querySelector('h2')).not.toBeNull()
    expect(column.classList.contains('relative')).toBe(false)
    dispatchNav('back')
    await flushPromises()
    await nextTick()
    expect(top).toBe(340)
    expect(document.activeElement).toBe(audio())
    w.unmount()
  })

  it('on the phone, Settings opens with no field focused: the list’s current row has it', async () => {
    const w = show()
    await flushPromises()
    await nextTick()
    expect(document.activeElement?.tagName).not.toBe('INPUT')
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-item')
    expect(document.activeElement?.getAttribute('aria-current')).toBe('page')
    w.unmount()
  })

  it('on the phone, Controls’ way back and B both return to the Settings list', async () => {
    const w = show({ inControls: true })
    await flushPromises()
    const back = document.getElementById('controls-back')!
    back.click()
    expect(w.findComponent(SettingsView).emitted('leaveControls')).toHaveLength(1)
    document.getElementById('hosted')!.focus()
    dispatchNav('back')
    await flushPromises()
    await nextTick()
    expect(w.findComponent(SettingsView).emitted('leaveControls')).toHaveLength(2)
    // The list is back: its rows, the pages' names.
    const rows = [...document.querySelectorAll('[data-slot="ed-item"]')].map(e => e.textContent)
    expect(rows.some(r => r?.includes(i18n.global.t('settings.pages.audio.name')))).toBe(true)
    expect(document.getElementById('hosted')).toBeNull()
    w.unmount()
  })

  it('desk: a category picked from Controls names its page, for Settings to open on it', async () => {
    layout.phone = false
    const w = show({ inControls: true })
    await flushPromises()
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
      .find(el => el.textContent?.includes(i18n.global.t('settings.pages.audio.name')))!
      .click()
    expect(w.findComponent(SettingsView).emitted('leaveControls')).toEqual([['audio']])
    w.unmount()
    // Mounted again on it (the shell's place changed), the page shown is that one.
    const again = show({ startPage: 'audio' })
    await flushPromises()
    expect(
      document.querySelector('[data-slot="ed-sidenav__item"][aria-current]')?.textContent,
    ).toContain(i18n.global.t('settings.pages.audio.name'))
    again.unmount()
  })

  it('TV and desk: back on a page, the focus is on its category, not the first one', async () => {
    for (const tv of [true, false]) {
      layout.phone = false
      layout.tv = tv
      const w = show({ startPage: 'saves' })
      await flushPromises()
      await nextTick()
      const active = document.activeElement
      expect(active?.getAttribute('data-slot')).toBe('ed-sidenav__item')
      expect(active?.getAttribute('aria-current')).not.toBeNull()
      expect(active?.textContent).toContain(i18n.global.t('settings.pages.saves.name'))
      w.unmount()
    }
  })

  it('desk and TV: Controls draws no way back of its own', async () => {
    layout.phone = false
    const w = show({ inControls: true })
    await flushPromises()
    expect(document.getElementById('hosted')).not.toBeNull()
    expect(document.getElementById('controls-back')).toBeNull()
    w.unmount()
  })

  it('a block the catalogue marks untitled draws no head; any other block draws its title', async () => {
    const w = show()
    await flushPromises()
    const open = async (page: string) => {
      ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
        .find(el => el.textContent?.includes(i18n.global.t(`settings.pages.${page}.name`)))!
        .click()
      await flushPromises()
    }
    const head = () => document.querySelector('[data-slot="ed-block__head"]')
    for (const [page, section] of [
      ['video', 'screen'],
      ['online', 'online'],
    ] as const) {
      await open(page)
      expect(head()?.textContent).toContain(i18n.global.t(`settings.sections.${page}.${section}`))
      dispatchNav('back')
      await flushPromises()
    }
    for (const page of ['audio', 'speed', 'about']) {
      await open(page)
      expect(head()).toBeNull()
      dispatchNav('back')
      await flushPromises()
    }
    w.unmount()
  })

  it('a jump to a row this device does not show opens its page with the page’s first focus', async () => {
    const w = show({ row: 'audio.out' })
    await flushPromises()
    await nextTick()
    expect(document.querySelector('h2')?.textContent).toContain(
      i18n.global.t('settings.pages.audio.name'),
    )
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-appbar__back')
    w.unmount()
  })

  it('a jump to a row with nothing to press focuses the row, named by it and by its Badge', async () => {
    const w = show({ row: 'saves.savedir' })
    await flushPromises()
    await nextTick()
    const row = document.querySelector<HTMLElement>('[data-setting-key="saves.savedir"]')!
    expect(document.activeElement).toBe(row)
    const said = (attr: string) =>
      row
        .getAttribute(attr)!
        .split(' ')
        .map(id => document.getElementById(id)!.textContent!.trim())
    expect(said('aria-labelledby')).toEqual([i18n.global.t('settings.saves.savedir.name')])
    expect(said('aria-describedby')).toContain(i18n.global.t('ds.bind.soon'))
    w.unmount()
  })

  it('«Solo le modificate» on every page but «Online e integrazioni»', async () => {
    const w = show()
    await flushPromises()
    const filter = async (page: string) => {
      ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
        .find(el => el.textContent?.includes(i18n.global.t(`settings.pages.${page}.name`)))!
        .click()
      await flushPromises()
      const there = !!document.querySelector('[data-slot="ed-scope__filter"]')
      dispatchNav('back')
      await flushPromises()
      return there
    }
    expect(await filter('video')).toBe(true)
    expect(await filter('online')).toBe(false)
    w.unmount()
  })

  it('«Informazioni»: one block with no title drawn; B from what a row opens goes back to it', async () => {
    const w = show()
    await flushPromises()
    const about = i18n.global.t('settings.pages.about.name')
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
      .find(el => el.textContent?.includes(about))!
      .click()
    await flushPromises()
    expect([...document.querySelectorAll('h2')].map(el => el.textContent?.trim())).toEqual([about])
    expect(document.querySelector('[data-slot="ed-block__head"]')).toBeNull()
    for (const key of ['about.lic', 'about.news']) {
      const button = () =>
        document.querySelector<HTMLElement>(`[data-setting-key="${key}"] button`)!
      button().click()
      await flushPromises()
      expect(document.querySelector('[data-setting-key]')).toBeNull()
      dispatchNav('back')
      await flushPromises()
      expect(document.activeElement).toBe(button())
    }
    w.unmount()
  })

  it('an untitled block keeps its title for a screen reader alone', async () => {
    layout.phone = false
    const w = show()
    await flushPromises()
    const blockTitles = () =>
      [...document.querySelectorAll('h2')].map(el => [
        el.textContent?.trim(),
        !el.closest('[data-slot="ed-block__head"]'),
      ])
    const open = async (name: string) => {
      ;[...document.querySelectorAll<HTMLElement>('button')]
        .find(el => el.textContent?.trim().startsWith(name))!
        .click()
      await flushPromises()
      await nextTick()
    }
    const audio = i18n.global.t('settings.pages.audio.name')
    await open(i18n.global.t('settings.pages.video.name'))
    expect(blockTitles()).toContainEqual([i18n.global.t('settings.sections.video.screen'), false])
    await open(audio)
    expect(blockTitles()).toContainEqual([audio, true])
    w.unmount()
  })

  it('in TV, ◀ ▶ on a hosted page’s row are left to that page', async () => {
    layout.phone = false
    layout.tv = true
    const w = show({ inControls: true })
    await flushPromises()
    const own = document.getElementById('hosted')!
    own.focus()
    dispatchNav('right')
    await flushPromises()
    expect(bridge.set).not.toHaveBeenCalled()
    w.unmount()
  })

  it('in TV, ◀ ▶ on a switch of a settings page flip it', async () => {
    layout.phone = false
    layout.tv = true
    const w = show()
    await flushPromises()
    await openTvCategory('video')
    const sw = document.querySelector<HTMLElement>('[data-setting-key] input')!
    sw.focus()
    dispatchNav('right')
    await flushPromises()
    expect(bridge.set).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('in TV, Start on a category goes into its page', async () => {
    layout.phone = false
    layout.tv = true
    const w = show()
    await flushPromises()
    const video = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]'),
    ].find(el => el.textContent?.includes(i18n.global.t('settings.pages.video.name')))!
    video.focus()
    dispatchNav('start')
    await flushPromises()
    await nextTick()
    expect(document.activeElement?.closest('[data-setting-key]')).not.toBeNull()
    w.unmount()
  })

  it('in TV, the keys’ bar follows the focus: categories, a switch, a choice card', async () => {
    layout.phone = false
    layout.tv = true
    document.documentElement.dataset.layout = 'tv'
    const w = show()
    await flushPromises()
    await openTvCategory('video')
    const at = async (el: HTMLElement) => {
      el.focus()
      await nextTick()
      return tvSettingsKeys.value
    }
    const category = document.querySelector<HTMLElement>('[data-slot="ed-sidenav__item"]')!
    expect(await at(category)).toMatchObject({ inNav: true })
    const sw = document.querySelector<HTMLElement>('[data-setting-key="video.fps"] input')!
    expect(await at(sw)).toMatchObject({ inNav: false, change: true })
    const card = document.querySelector<HTMLElement>(
      '[data-setting-key="video.surround"] [data-slot="ed-card"]',
    )!
    expect(await at(card)).toMatchObject({ inNav: false, change: false })
    // Back to the categories with the controller: the bar names theirs again.
    expect(await at(category)).toMatchObject({ inNav: true })
    w.unmount()
  })

  it('desk: «Avanzate» lists its pages; one opens with a way back to it, its row still lit (a11-104)', async () => {
    layout.phone = false
    const groups = SCHEMA.groups
    // A folded group holding «Online», taken out of «Gioco» for this test.
    SCHEMA.groups = [
      groups[0]!,
      { ...groups[1]!, pages: groups[1]!.pages.filter(p => p !== 'online') },
      { id: 'advanced', pages: ['online'], untitled: false, folded: true },
    ]
    try {
      const w = show()
      await flushPromises()
      const advanced = i18n.global.t('settings.groups.advanced')
      const item = () =>
        [...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')].find(el =>
          el.textContent?.includes(advanced),
        )!
      item().click()
      await flushPromises()
      await nextTick()
      const row = document.querySelector<HTMLElement>('[data-settings-page="online"]')!
      expect(row.textContent).toContain(i18n.global.t('settings.pages.online.name'))
      // Vue drops an event no later than its listener's attaching (same millisecond in a fast run).
      await new Promise(r => setTimeout(r, 2))
      row.click()
      await flushPromises()
      await nextTick()
      expect(document.querySelector('[data-settings-page="online"]')).toBeNull()
      expect(document.querySelector('[data-setting-key="online.wfc"]')).not.toBeNull()
      expect(item().getAttribute('aria-current')).not.toBeNull()
      document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
      await flushPromises()
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(document.querySelector('[data-settings-page="online"]'))
      // Picked from the list, the focus goes into the page (its row is gone), not to <body>.
      await new Promise(r => setTimeout(r, 2))
      document.querySelector<HTMLElement>('[data-settings-page="online"]')!.click()
      await flushPromises()
      await nextTick()
      await nextTick()
      expect(document.activeElement).not.toBe(document.body)
      expect(document.querySelector('[data-setting-key="online.wfc"]')).not.toBeNull()
      // B (and Esc, the same step) on that page: back to «Avanzate», on its row.
      dispatchNav('back')
      await flushPromises()
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(document.querySelector('[data-settings-page="online"]'))
      w.unmount()
    } finally {
      SCHEMA.groups = groups
    }
  })

  it('desk: ▶ from a category enters the page, never a control outside Settings', async () => {
    layout.phone = false
    // A control of the shell above the page, as the top bar's search.
    const outside = document.createElement('button')
    outside.textContent = 'Shell search'
    const w = showInShell(outside)
    await flushPromises()
    await nextTick()
    const online = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]'),
    ].find(el => el.textContent?.includes(i18n.global.t('settings.pages.online.name')))!
    online.click()
    await flushPromises()
    // The geometry of the real layout (the shell's search nearer than the page's rows) is the
    // headless walk's (`setwalk-online-d1280`); here the step lands in the page, the row's control.
    online.focus()
    const wfc = document.querySelector<HTMLElement>('[data-setting-key="online.wfc"] input')!
    expect(document.body.contains(outside)).toBe(true)
    // The shell's control nearer the category than any of the page's (as on a short page).
    online.getBoundingClientRect = () => rect(100, 700)
    outside.getBoundingClientRect = () => rect(160, 690)
    for (const el of document.querySelectorAll<HTMLElement>('main *'))
      if (el !== online && !el.closest('[data-slot="ed-sidenav"]'))
        el.getBoundingClientRect = () => rect(900, 300)
    wfc.getBoundingClientRect = () => rect(600, 300)
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement).toBe(wfc)
    w.unmount()
  })

  // Ridisegno 25f (PM's decision): ▶ enters at the page's first row, not the row nearest a low
  // category.
  it('desk: ▶ from a low category enters the page at its first row', async () => {
    layout.phone = false
    const w = show()
    await flushPromises()
    await nextTick()
    const online = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]'),
    ].find(el => el.textContent?.includes(i18n.global.t('settings.pages.online.name')))!
    online.click()
    await flushPromises()
    online.focus()
    // The category low on the left; the page's last row level with it, its first far up.
    online.getBoundingClientRect = () => rect(100, 700)
    for (const el of document.querySelectorAll<HTMLElement>('main *'))
      if (!el.closest('[data-slot="ed-sidenav"]'))
        el.getBoundingClientRect = () =>
          el.closest('[data-setting-key="online.discord"]') ? rect(600, 700) : rect(600, 100)
    dispatchNav('right')
    await nextTick()
    const first = document.querySelector('[data-setting-key]')!
    expect(first.getAttribute('data-setting-key')).toBe('online.wfc')
    expect(first.contains(document.activeElement)).toBe(true)
    w.unmount()
  })

  // Ridisegno 25f: the controller's walk down «Audio» went on from its last row into the SideNav.
  it('desk: ↓ at the end of a page stays on its last row', async () => {
    layout.phone = false
    const w = showInShell(document.createElement('div'))
    await flushPromises()
    await nextTick()
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
      .find(el => el.textContent?.includes(i18n.global.t('settings.pages.online.name')))!
      .click()
    await flushPromises()
    const control = document.querySelector<HTMLElement>('[data-setting-key="online.wfc"] input')!
    // Every element of the page above the last row's control, the SideNav's categories below it.
    for (const el of document.querySelectorAll<HTMLElement>('main *'))
      el.getBoundingClientRect = () =>
        el.closest('[data-slot="ed-sidenav"]') ? rect(100, 900) : rect(600, 100)
    control.getBoundingClientRect = () => rect(600, 500)
    control.focus()
    dispatchNav('down')
    await nextTick()
    expect(document.activeElement).toBe(control)
    w.unmount()
  })

  // Review of 25f: the ↓ kept in the page left out what Settings puts beside the page's column.
  it('desk: ↓ from the last row reaches a foot moved out of the page column', async () => {
    layout.phone = false
    const w = showInShell(document.createElement('div'))
    await flushPromises()
    await nextTick()
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
      .find(el => el.textContent?.includes(i18n.global.t('settings.pages.online.name')))!
      .click()
    await flushPromises()
    // What StorageDeleteBar teleports into the foot under the page («Elimina N»).
    const foot = document.querySelector('main')!.nextElementSibling as HTMLElement
    const action = document.createElement('button')
    action.textContent = 'Delete 2'
    foot.append(action)
    const control = document.querySelector<HTMLElement>('[data-setting-key="online.wfc"] input')!
    for (const el of document.querySelectorAll<HTMLElement>('main *'))
      el.getBoundingClientRect = () =>
        el.closest('[data-slot="ed-sidenav"]') ? rect(100, 600) : rect(600, 100)
    control.getBoundingClientRect = () => rect(600, 500)
    action.getBoundingClientRect = () => rect(600, 700)
    control.focus()
    dispatchNav('down')
    await nextTick()
    expect(document.activeElement).toBe(action)
    w.unmount()
  })

  it('desk: ↓ then ↑ on «Licences» steps through its column and comes back', async () => {
    layout.phone = false
    // In the shell's scope, as in the app: the section is consulted before the grid there.
    const w = showInShell(document.createElement('div'))
    await flushPromises()
    await nextTick()
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
      .find(el => el.textContent?.includes(i18n.global.t('settings.pages.about.name')))!
      .click()
    await flushPromises()
    document
      .querySelector<HTMLElement>('[data-setting-key="about.lic"] :is(button, a, [role=link])')!
      .click()
    await flushPromises()
    await nextTick()
    const texts = [...document.querySelectorAll<HTMLElement>('main [tabindex="0"][data-ring]')]
    expect(texts.length).toBeGreaterThanOrEqual(3)
    const [first, second, third] = texts as [HTMLElement, HTMLElement, HTMLElement]
    // Laid out (the column's order counts only what is drawn), the third text nearer the first
    // than the second is: a spatial step would skip the second.
    for (const el of texts) el.getClientRects = () => [rect(0, 0)] as unknown as DOMRectList
    for (const el of document.querySelectorAll<HTMLElement>('main *'))
      el.getBoundingClientRect = () => rect(100, 900)
    first.getBoundingClientRect = () => rect(600, 100)
    second.getBoundingClientRect = () => rect(900, 300)
    third.getBoundingClientRect = () => rect(600, 200)
    first.focus()
    dispatchNav('down')
    await nextTick()
    expect(document.activeElement).toBe(second)
    dispatchNav('up')
    await nextTick()
    expect(document.activeElement).toBe(first)
    w.unmount()
  })

  // The game folders (their summary row, #471) and a switch, both changed: only the switch can be
  // put back.
  const WAY_BACK = '[data-slot="ed-setting__origin"] button'
  async function showLibrary(density: { phone: boolean; tv: boolean }) {
    Object.assign(layout, density)
    if (density.tv) document.documentElement.dataset.layout = 'tv'
    const w = show({ row: 'library.folders' })
    await flushPromises()
    await nextTick()
    const row = (key: string) => document.querySelector<HTMLElement>(`[data-setting-key="${key}"]`)!
    return { w, folders: row('library.folders'), other: row('library.watch') }
  }

  it.each([
    ['desk', { phone: false, tv: false }],
    ['phone', { phone: true, tv: false }],
    ['TV', { phone: false, tv: true }],
  ])('%s: the game folders offer no reset, another changed row does', async (_, density) => {
    const { w, folders, other } = await showLibrary(density)
    expect(folders.textContent).toContain(i18n.global.t('ds.setting.modified'))
    expect(folders.querySelector(WAY_BACK)).toBeNull()
    expect(other.querySelector(WAY_BACK)).not.toBeNull()
    // X, from every control of the row.
    for (const el of folders.querySelectorAll<HTMLElement>('button')) {
      el.focus()
      dispatchNav('more')
    }
    await flushPromises()
    expect(bridge.reset).not.toHaveBeenCalled()
    if (density.tv) {
      expect(tvSettingsKeys.value.reset).toBe(false)
      other.querySelector<HTMLElement>('input')!.focus()
      await nextTick()
      expect(tvSettingsKeys.value.reset).toBe(true)
      dispatchNav('more')
      expect(bridge.reset).toHaveBeenCalledExactlyOnceWith('library.watch', expect.anything())
    }
    w.unmount()
  })

  it('the folders’ row gone with «Changed only» on: the focus goes to a control still there', async () => {
    const { w } = await showLibrary({ phone: false, tv: false })
    bridge.rows = [bridge.rows[0]!]
    bridge.changed.forEach(cb => cb({ key: 'library.watch' }))
    await flushPromises()
    const only = document.querySelector<HTMLElement>('[data-slot="ed-page"] input')!
    only.click()
    await flushPromises()
    expect(document.querySelectorAll('[data-setting-key]')).toHaveLength(1)
    // «Gestisci cartelle», the summary row's button, holds the focus.
    const manage = document.querySelector<HTMLElement>(
      '[data-setting-key="library.folders"] button',
    )!
    manage.focus()
    expect(document.activeElement).toBe(manage)
    const went: Element[] = []
    const log = (e: FocusEvent) => went.push(e.target as Element)
    document.addEventListener('focusin', log)
    bridge.rows = []
    bridge.changed.forEach(cb => cb({ key: 'library.folders' }))
    await flushPromises()
    document.removeEventListener('focusin', log)
    expect(document.querySelectorAll('[data-setting-key]')).toHaveLength(0)
    expect(went).toEqual([only])
    expect(document.activeElement).toBe(only)
    w.unmount()
  })

  it('«Gestisci cartelle» opens «Cartelle dei giochi»; its way back returns to the button (#471)', async () => {
    const { w, folders } = await showLibrary({ phone: false, tv: false })
    folders.querySelector<HTMLElement>('button')!.click()
    await flushPromises()
    const title = i18n.global.t('library.folders.title')
    expect(document.querySelector('[data-slot="ed-appbar__title"]')?.textContent?.trim()).toBe(
      title,
    )
    document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
    await flushPromises()
    const back = document.querySelector('[data-setting-key="library.folders"] button')
    expect(document.activeElement).toBe(back)
    w.unmount()
  })

  // Ridisegno 2 · 14 (a13-001): Settings takes Back first on the phone, so it asks the search.
  it('phone: Back on a setting opened from the search opens its results again, once', async () => {
    rememberResults('volume')
    const w = show({ row: 'audio.out' })
    await flushPromises()
    await nextTick()
    document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
    expect(searchState.open).toBe(true)
    expect(searchState.query).toBe('volume')
    // The page stays under the search; with the results taken, Back is the list again.
    searchState.open = false
    document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
    await flushPromises()
    expect(searchState.open).toBe(false)
    // The list is back: its rows, the pages' names.
    const rows = [...document.querySelectorAll('[data-slot="ed-item"]')].map(e => e.textContent)
    expect(rows.some(r => r?.includes(i18n.global.t('settings.pages.video.name')))).toBe(true)
    w.unmount()
  })

  it('phone: a page picked in Settings forgets the results', async () => {
    rememberResults('volume')
    const w = show()
    await flushPromises()
    const item = [...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')].find(el =>
      el.textContent?.includes(i18n.global.t('settings.pages.audio.name')),
    )!
    item.click()
    await flushPromises()
    document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
    expect(searchState.open).toBe(false)
    w.unmount()
  })
})

describe('SettingsView, «Disposizione degli schermi»', () => {
  it('offers «Personalizzata» only with a custom layout saved at the level edited', async () => {
    const hasCustom = async () => {
      const w = show({ startPage: 'screens' })
      await flushPromises()
      await nextTick()
      const has = w.findComponent(OpeningLayoutRow).props('hasCustom')
      w.unmount()
      return has
    }
    expect(await hasCustom()).toBe(false)
    bridge.screens = [{ key: 'screens.custom', value: ['top:0'], source: 'console', changed: true }]
    expect(await hasCustom()).toBe(true)
  })

  it('«Anteprima» stands beside «Schermi e immagine» on the computer only (a11-010)', async () => {
    for (const phone of [false, true]) {
      layout.phone = phone
      const w = show({ startPage: 'screens' })
      await flushPromises()
      expect(w.findComponent(ScreensPreview).exists()).toBe(!phone)
      w.unmount()
    }
  })
})

describe('SettingsView, the search’s results (a11-031 … a11-033)', () => {
  const name = () => i18n.global.t('settings.library.watch.name')
  const result = () => document.querySelector<HTMLElement>('[data-result-key="library.watch"]')
  const type = async (q: string) => {
    settingsSearch.query = q
    await flushPromises()
    await nextTick()
  }

  it('a result opens its page on the row, and B goes back to the results', async () => {
    layout.phone = false
    const w = show()
    await flushPromises()
    await type(name())
    // A row to open, not the setting's control.
    expect(document.querySelector('[data-setting-key]')).toBeNull()
    expect(result()!.querySelector('mark')?.textContent).toBe(name())
    await new Promise(r => setTimeout(r, 2))
    result()!.click()
    await flushPromises()
    await nextTick()
    expect(settingsSearch.query).toBe('')
    expect(
      document.activeElement?.closest('[data-setting-key]')?.getAttribute('data-setting-key'),
    ).toBe('library.watch')
    dispatchNav('back')
    await flushPromises()
    await nextTick()
    expect(settingsSearch.query).toBe(name())
    expect(document.activeElement).toBe(result())
    w.unmount()
  })

  it('on the phone the search is a screen of its own, closed by its way back', async () => {
    const w = show()
    await flushPromises()
    document.querySelector<HTMLElement>('input[type="search"]')!.click()
    await nextTick()
    expect(document.querySelector('[data-slot="ed-item"]')).toBeNull()
    expect(document.body.textContent).toContain(i18n.global.t('settingsUi.searchLead'))
    document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!.click()
    await flushPromises()
    await nextTick()
    expect(document.querySelector('[data-slot="ed-appbar__back"]')).toBeNull()
    expect(document.querySelector('[data-slot="ed-item"]')).not.toBeNull()
    w.unmount()
  })
})
