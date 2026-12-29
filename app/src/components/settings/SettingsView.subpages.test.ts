// The pages under Salvataggi and Cloud (#497's, stubbed here) in the page's place: opened from
// their row, B shows the page again with the focus on that row; opened for another screen's
// button, B goes back there (`leave`); the import from «Tutti i salvataggi» closes back to it; a
// row's jump that lands under a page is carried out here, not by the shell.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import { useNavHarness } from '@/design-system/components/navHarness'
import { provideShellJump } from '@/components/shell/useShellJump'
import { cloud } from '@/components/cloud/cloudState'
import SettingsView from './SettingsView.vue'
import { settingsSearch } from './settingsSearch'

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
  device: 'desktop',
  currentPhase: 1,
  pages: ['cloud', 'saves'],
  groups: [
    { id: 'top', pages: ['cloud'], untitled: true, folded: false },
    { id: 'game', pages: ['saves'], untitled: false, folded: false },
  ],
  sections: [
    { page: 'cloud', id: 'account', keys: ['cloud.sgames'], untitled: false },
    { page: 'cloud', id: 'what', keys: ['cloud.ssaves'], untitled: false },
    { page: 'saves', id: 'manage', keys: ['saves.import'], untitled: true },
    { page: 'saves', id: 'settings', keys: ['saves.autoexit'], untitled: false },
  ],
  entries: [
    { ...entry('cloud.sgames', 'cloud'), kind: { type: 'action', style: 'button' } },
    entry('cloud.ssaves', 'cloud'),
    { ...entry('saves.import', 'saves'), kind: { type: 'action', style: 'button' } },
    entry('saves.autoexit', 'saves'),
  ],
} as unknown as SettingsSchema

vi.mock('@/emu', () => ({
  emu: {
    settings: {
      schema: () => Promise.resolve(SCHEMA),
      page: () => Promise.resolve([]),
      recent: () => Promise.resolve([]),
      set: () => Promise.resolve(),
      reset: () => Promise.resolve(),
      gameScope: () => Promise.resolve(null),
      onChanged: () => Promise.resolve(() => {}),
    },
    library: {},
  },
}))
vi.mock('@/composables/useDeviceLayout', async importOriginal => {
  const { computed } = await import('vue')
  return {
    ...(await importOriginal<object>()),
    useDeviceLayout: () => ({
      touchDensity: computed(() => false),
      device: computed(() => 'desktop'),
    }),
  }
})

/** A stub page: a button per event it emits, named by the page and the event. */
function stub(name: string, events: string[]) {
  return {
    default: defineComponent({
      name,
      emits: events,
      setup:
        (_, { emit }) =>
        () =>
          h(
            'div',
            { 'data-stub': name },
            events.map(e => h('button', { 'data-ev': `${name}:${e}`, onClick: () => emit(e) }, e)),
          ),
    }),
  }
}
// As the real page marks them: the list is the page's first row (`data-page-row`), the import
// row is `saves.import`'s.
vi.mock('@/components/saves/SavesSettingsPage.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'SavesSettingsPage',
      emits: ['openAll', 'openImport'],
      setup:
        (_, { emit }) =>
        () =>
          h('div', { 'data-stub': 'SavesSettingsPage', 'data-page-row': '' }, [
            h('button', { 'data-ev': 'SavesSettingsPage:openAll', onClick: () => emit('openAll') }),
            h('button', {
              'data-ev': 'SavesSettingsPage:openImport',
              'data-setting-key': 'saves.import',
              onClick: () => emit('openImport'),
            }),
          ]),
    }),
  }
})
vi.mock('@/components/saves/AllSavesPage.vue', () =>
  stub('AllSavesPage', ['close', 'openImport', 'openLibrary']),
)
vi.mock('@/components/saves/ImportSavePage.vue', () => stub('ImportSavePage', ['close']))
vi.mock('@/components/cloud/CloudGamesPage.vue', () => stub('CloudGamesPage', ['close']))
vi.mock('@/components/cloud/CloudSyncPage.vue', () => stub('CloudSyncPage', ['close']))
vi.mock('@/components/cloud/CloudDevicesPage.vue', () => stub('CloudDevicesPage', ['close']))
vi.mock('@/components/cloud/CloudActivityPage.vue', () => stub('CloudActivityPage', ['close']))
vi.mock('@/components/cloud/CloudSettingsPage.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'CloudSettingsPage',
      props: { shown: Boolean },
      emits: ['open'],
      setup:
        (props, { emit }) =>
        () =>
          h('div', { 'data-stub': 'CloudSettingsPage', 'data-shown': String(props.shown) }, [
            // Two rows: the focus must come back to the one pressed, not to the page's first.
            h('button', { 'data-ev': 'cloud:games', onClick: () => emit('open', 'games') }, 'g'),
            h(
              'button',
              { 'data-ev': 'cloud:devices', onClick: () => emit('open', 'devices') },
              'd',
            ),
          ]),
    }),
  }
})

const jumps: string[] = []
function show(props: Record<string, unknown> = {}) {
  return mount(
    defineComponent(() => {
      provideToasts(createToasts())
      provideShellJump(j => jumps.push(j))
      return () => h(SettingsView, { game: null, ...props })
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
}
const press = async (ev: string) => {
  // Vue ignores an event older than its listener: the button was drawn in this millisecond.
  await new Promise(r => setTimeout(r, 2))
  document.querySelector<HTMLElement>(`[data-ev="${ev}"]`)!.click()
  await flushPromises()
  await nextTick()
}
/** Drawn and not hidden (the page stays mounted under its subpage, `display: none`). */
const shown = (name: string) => {
  const el = document.querySelector(`[data-stub="${name}"]`)
  return !!el && !el.closest('[style*="display: none"]')
}

/** Signed in to Google, or not (the credential store asked). */
function signedIn(on: boolean) {
  cloud.status = {
    signedIn: on,
    syncing: false,
    error: null,
    conflicts: [],
    pending: [],
    lastSync: null,
  } as unknown as typeof cloud.status
  cloud.statusChecked = true
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  signedIn(true)
  jumps.length = 0
  document.body.innerHTML = ''
})

describe('SettingsView, the pages under Salvataggi and Cloud', () => {
  it('the current category picked again leaves its subpage', async () => {
    const w = show({ startPage: 'saves', sub: 'allSaves' })
    await flushPromises()
    expect(shown('AllSavesPage')).toBe(true)
    await new Promise(r => setTimeout(r, 2))
    ;[...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
      .find(el => el.textContent?.includes(i18n.global.t('settings.pages.saves.name')))!
      .click()
    await flushPromises()
    await nextTick()
    expect(shown('AllSavesPage')).toBe(false)
    expect(shown('SavesSettingsPage')).toBe(true)
    w.unmount()
  })

  it('a result of the page already shown opens it, the search closed', async () => {
    const w = show({ startPage: 'saves' })
    await flushPromises()
    // The computer's search: the top bar's field (the shell's), its words in settingsSearch.
    settingsSearch.query = 'other emulators'
    await flushPromises()
    await nextTick()
    await new Promise(r => setTimeout(r, 2))
    document.querySelector<HTMLElement>('[data-result-key="saves.import"]')!.click()
    await flushPromises()
    await nextTick()
    expect(settingsSearch.query).toBe('')
    // The page was there already: what shows the result was followed is its row's focus.
    expect(document.activeElement?.getAttribute('data-setting-key')).toBe('saves.import')
    expect(jumps).toEqual([])
    w.unmount()
  })

  it('«Giochi su Google Drive» found while signed out stays on the Cloud page (its sign-in)', async () => {
    signedIn(false)
    const out = show({ row: 'cloud.sgames' })
    await flushPromises()
    await nextTick()
    expect(shown('CloudSettingsPage')).toBe(true)
    expect(shown('CloudGamesPage')).toBe(false)
    out.unmount()
    signedIn(true)
    const signed = show({ row: 'cloud.sgames' })
    await flushPromises()
    await nextTick()
    expect(shown('CloudGamesPage')).toBe(true)
    signed.unmount()
  })

  it('Cloud draws #497’s page; a row’s page closes back to it, the focus on the row', async () => {
    const w = show({ startPage: 'cloud' })
    await flushPromises()
    expect(shown('CloudSettingsPage')).toBe(true)
    // Not the catalogue's rows: they are on «Cosa sincronizzare».
    expect(document.querySelector('[data-setting-key="cloud.ssaves"]')).toBeNull()
    const row = document.querySelector<HTMLElement>('[data-ev="cloud:devices"]')!
    row.focus()
    await press('cloud:devices')
    expect(shown('CloudDevicesPage')).toBe(true)
    expect(shown('CloudSettingsPage')).toBe(false)
    // Told it is covered: its status card silences no failure there.
    const page = document.querySelector('[data-stub="CloudSettingsPage"]')!
    expect(page.getAttribute('data-shown')).toBe('false')
    await press('CloudDevicesPage:close')
    expect(page.getAttribute('data-shown')).toBe('true')
    expect(shown('CloudSettingsPage')).toBe(true)
    expect(document.activeElement?.getAttribute('data-ev')).toBe('cloud:devices')
    expect(w.findComponent(SettingsView).emitted('leave')).toBeUndefined()
    w.unmount()
  })

  it('Salvataggi: its own top instead of the import row; the import returns to the list', async () => {
    const w = show({ startPage: 'saves' })
    await flushPromises()
    expect(shown('SavesSettingsPage')).toBe(true)
    // The catalogue's row is not drawn: only the page's own, which carries its key.
    expect(
      document.querySelectorAll('[data-setting-key="saves.import"]:not([data-ev])'),
    ).toHaveLength(0)
    expect(document.querySelector('[data-setting-key="saves.autoexit"]')).not.toBeNull()
    // «Importa un salvataggio…», the second of its rows: B comes back to it.
    document.querySelector<HTMLElement>('[data-ev="SavesSettingsPage:openImport"]')!.focus()
    await press('SavesSettingsPage:openImport')
    expect(shown('ImportSavePage')).toBe(true)
    expect(shown('SavesSettingsPage')).toBe(false)
    await press('ImportSavePage:close')
    expect(document.activeElement?.getAttribute('data-ev')).toBe('SavesSettingsPage:openImport')
    await press('SavesSettingsPage:openAll')
    expect(shown('AllSavesPage')).toBe(true)
    await press('AllSavesPage:openImport')
    expect(shown('ImportSavePage')).toBe(true)
    await press('ImportSavePage:close')
    expect(shown('AllSavesPage')).toBe(true)
    await press('AllSavesPage:close')
    expect(shown('SavesSettingsPage')).toBe(true)
    expect(w.findComponent(SettingsView).emitted('leave')).toBeUndefined()
    w.unmount()
  })

  it('opened for another screen’s button, B goes back there', async () => {
    const w = show({ startPage: 'saves', sub: 'importSave', saveGame: 'gba:01' })
    await flushPromises()
    expect(shown('ImportSavePage')).toBe(true)
    await press('ImportSavePage:close')
    expect(w.findComponent(SettingsView).emitted('leave')).toHaveLength(1)
    w.unmount()
  })

  it('shown again by Back, its B stays in Settings', async () => {
    const w = show({ startPage: 'saves', sub: 'allSaves', subReturned: true })
    await flushPromises()
    await press('AllSavesPage:close')
    expect(shown('SavesSettingsPage')).toBe(true)
    expect(w.findComponent(SettingsView).emitted('leave')).toBeUndefined()
    w.unmount()
  })

  it('«Tutti i salvataggi»’s E03 «Apri la Libreria» reaches the shell', async () => {
    const w = show({ startPage: 'saves', sub: 'allSaves' })
    await flushPromises()
    await press('AllSavesPage:openLibrary')
    expect(w.findComponent(SettingsView).emitted('openLibrary')).toHaveLength(1)
    expect(jumps).toEqual([])
    w.unmount()
  })
})

describe('SettingsView, the computer’s one search field (a11-033)', () => {
  it('reads the top bar’s words, and leaves none behind for another section', async () => {
    settingsSearch.query = 'left over'
    const w = show({ startPage: 'saves' })
    await flushPromises()
    expect(settingsSearch.query).toBe('')
    settingsSearch.query = 'autoexit'
    await flushPromises()
    await nextTick()
    // The results in the page's place: the page's own top is gone.
    expect(shown('SavesSettingsPage')).toBe(false)
    expect(document.querySelector('[data-result-key="saves.autoexit"]')).not.toBeNull()
    w.unmount()
    expect(settingsSearch.query).toBe('')
  })
})

describe('SettingsView, rows Salvataggi draws itself', () => {
  it('a search for «Importa un salvataggio…» lands on its row', async () => {
    const w = show({ row: 'saves.import' })
    await flushPromises()
    await nextTick()
    expect(document.activeElement?.getAttribute('data-ev')).toBe('SavesSettingsPage:openImport')
    w.unmount()
  })

  it('▶ from the category enters at «Tutti i salvataggi», before the settings’ rows', async () => {
    const w = show({ startPage: 'saves' })
    await flushPromises()
    await nextTick()
    const item = [...document.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')].find(
      el => el.textContent?.includes(i18n.global.t('settings.pages.saves.name')),
    )!
    item.focus()
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement?.getAttribute('data-ev')).toBe('SavesSettingsPage:openAll')
    w.unmount()
  })
})
