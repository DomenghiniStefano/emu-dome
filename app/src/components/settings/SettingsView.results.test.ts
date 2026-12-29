// What a search result does, over the catalogue's real settings and the real views that draw them
// («Controller e tastiera», «Cosa sincronizzare»): a result drawn on a page opens it with the row
// ringed, and Back returns to the results.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { cloud } from '@/components/cloud/cloudState'
import { SettingRow } from '@/design-system/components/setting-row'
import { useNavHarness } from '@/design-system/components/navHarness'
import { DS_TEXTS } from '@/design-system/lib/texts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import catalog from '@/generated/settings-catalog.json'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { dispatchNav, useNavScope } from '@/nav'
import { settingsSearch } from './settingsSearch'
import SettingsView from './SettingsView.vue'

useNavHarness()

type CatalogEntry = (typeof catalog.entries)[number]

function kindOf(e: CatalogEntry) {
  const options = e.options
  switch (e.kind) {
    case 'choice':
      return { type: e.kind, style: 'segments', options, moreAtRuntime: false }
    case 'multi':
    case 'apply':
      return { type: e.kind, options }
    case 'slider':
      return { type: e.kind, min: 0, max: 100, step: 1, unit: 'percent' }
    case 'action':
      return { type: e.kind, style: 'button' }
    case 'dateTime':
      return { type: e.kind, minYear: 2000, maxYear: 2099 }
    case 'colour':
      return { type: e.kind, swatches: catalog.colours['general.accent'].swatches }
    default:
      return { type: e.kind }
  }
}
const DEFAULTS: Record<string, unknown> = {
  toggle: false,
  slider: 0,
  multi: [],
  bindings: [],
  folders: [],
  screenLayout: [],
}

/** The catalogue's JSON has no sections' keys: one block a page, and the blocks the pages treat
 * apart (catalog.rs: «Cosa sincronizzare» and «Quando», «Ricerca» of Libreria, Salvataggi's
 * `manage`). */
const APART: Record<string, string> = {
  ...Object.fromEntries(['ssaves', 'squick', 'ssettings'].map(k => [`cloud.${k}`, 'what'])),
  ...Object.fromEntries(
    ['spull', 'spush', 'speriod', 'sbg', 'sstart', 'swifi'].map(k => [`cloud.${k}`, 'when']),
  ),
  'library.scanstart': 'search',
  'library.watch': 'search',
  'saves.import': 'manage',
}
const sectionOf = (e: CatalogEntry) => APART[e.key] ?? 'all'

const SCHEMA = {
  device: 'desktop',
  currentPhase: 3,
  pages: catalog.pages,
  groups: [{ id: 'game', pages: catalog.pages, untitled: false, folded: false }],
  sections: catalog.pages.flatMap(page => {
    const own = catalog.entries.filter(e => e.page === page)
    return [...new Set(own.map(sectionOf))].map(id => ({
      page,
      id,
      keys: own.filter(e => sectionOf(e) === id).map(e => e.key),
      untitled: true,
    }))
  }),
  entries: catalog.entries.map(
    e =>
      ({
        key: e.key,
        page: e.page,
        kind: kindOf(e),
        default: DEFAULTS[e.kind] ?? '',
        levels: e.levels,
        consoles: e.consoles,
        perDevice: false,
        platform: 'all',
        phase: 0,
        hiddenOptions: [],
        synonyms: [],
        mostUsed: false,
        needsNativeVideo: false,
        wired: true,
        unsupportedConsoles: [],
      }) as unknown as SettingEntry,
  ),
} as unknown as SettingsSchema

const controller = vi.hoisted(() => ({
  id: 1,
  name: 'Pad',
  family: 'xbox',
  vendor: 0,
  product: 0,
  battery: null,
}))
const device = vi.hoisted(() => ({ pad: true }))
const stored = vi.hoisted(() => ({ set: vi.fn(() => Promise.resolve()) }))
vi.mock('@/emu', () => {
  const listen = () => Promise.resolve(() => {})
  return {
    backgroundThumbUrl: () => '',
    emu: {
      about: { licences: () => Promise.resolve([]), news: () => Promise.resolve([]) },
      appVersion: () => Promise.resolve('0.0.1'),
      graphicsApi: () => Promise.resolve(null),
      bios: { status: () => Promise.resolve([]) },
      effects: {},
      updates: { status: () => Promise.resolve(null), onChanged: listen },
      controls: {
        pads: () => Promise.resolve(device.pad ? [controller] : []),
        watch: () => Promise.resolve(),
        capture: () => Promise.resolve(),
        onPadState: listen,
        bindings: () =>
          Promise.resolve({
            modifier: 'l3',
            remap: [{ button: 'a', source: 'east', default: 'east', changed: false }],
            combos: [
              {
                hotkey: 'menu',
                pos: 'start',
                default: 'start',
                status: 'active',
                toRemember: true,
              },
            ],
          }),
      },
      onGamepadConnected: listen,
      onGamepadChanged: listen,
      onGamepadDisconnected: listen,
      settings: {
        schema: () => Promise.resolve(SCHEMA),
        page: () => Promise.resolve([]),
        recent: () => Promise.resolve([]),
        set: stored.set,
        reset: () => Promise.resolve(),
        gameScope: () => Promise.resolve(null),
        runtimeOptions: () => Promise.resolve([]),
        backgroundName: () => Promise.resolve(null),
        onChanged: listen,
      },
      library: {},
    },
  }
})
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
vi.mock('@/composables/useUiMode', async importOriginal => ({
  ...(await importOriginal<object>()),
  uiMode: {
    tv: false,
    get pad() {
      return device.pad ? controller : null
    },
    ask: null,
    confirm: 'right',
  },
}))
vi.mock('@/components/cloud/CloudSettingsPage.vue', () => ({
  default: { name: 'CloudSettingsPage', render: () => null },
}))

/** As the shell holds it: one nav scope, and «Controller e tastiera» the same mount. */
function show(startInControls = false) {
  const inControls = ref(startInControls)
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      const shell = ref<HTMLElement | null>(null)
      useNavScope(shell)
      return () =>
        h('div', { ref: shell }, [
          h(SettingsView, {
            game: null,
            inControls: inControls.value,
            onOpenControls: () => (inControls.value = true),
            onLeaveControls: () => (inControls.value = false),
          }),
        ])
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
  return { w, inControls }
}
async function settle() {
  for (let i = 0; i < 3; i++) {
    await flushPromises()
    await nextTick()
  }
}
async function search(q: string) {
  settingsSearch.query = q
  await settle()
}
const resultOf = (key: string) => document.querySelector<HTMLElement>(`[data-result-key="${key}"]`)
const rowOf = (key: string) => document.querySelector<HTMLElement>(`[data-setting-key="${key}"]`)
async function open(key: string) {
  // Vue ignores an event older than its listener: the result was drawn in this millisecond.
  await new Promise(r => setTimeout(r, 2))
  resultOf(key)!.click()
  await settle()
}
async function back() {
  dispatchNav('back')
  await settle()
}
const ringed = (w: VueWrapper, key: string) =>
  w
    .findAllComponents(SettingRow)
    .find(r => (r.element as HTMLElement).dataset.settingKey === key)
    ?.props('highlighted')

beforeEach(() => {
  i18n.global.locale.value = 'en'
  device.pad = true
  stored.set.mockClear()
  cloud.status = {
    signedIn: true,
    syncing: false,
    error: null,
    conflicts: [],
    pending: [],
    lastSync: null,
  } as unknown as typeof cloud.status
  cloud.statusChecked = true
  document.body.innerHTML = ''
})

describe('SettingsView, a result on «Controller e tastiera»', () => {
  it.each([
    ['the hub', 'pad.confirm'],
    ['the keyboard', 'pad.keytable'],
    ['C02', 'pad.ab'],
    ['C02’s table', 'pad.remap'],
    ['C03', 'pad.mod'],
    ['C03’s shortcuts', 'pad.combos'],
    ['C04', 'pad.dead'],
  ])('on %s (%s): the row, and Back to the results', async (_, key) => {
    const { w, inControls } = show()
    await settle()
    await search(key)
    await open(key)
    expect(inControls.value).toBe(true)
    expect(settingsSearch.query).toBe('')
    expect(rowOf(key)!.contains(document.activeElement)).toBe(true)
    await back()
    expect(settingsSearch.query).toBe(key)
    expect(inControls.value).toBe(false)
    expect(document.activeElement).toBe(resultOf(key))
    w.unmount()
  })

  it('the row is ringed', async () => {
    const { w } = show()
    await settle()
    await search('pad.dead')
    await open('pad.dead')
    expect(ringed(w, 'pad.dead')).toBe(true)
    expect(ringed(w, 'pad.trig')).toBe(false)
    w.unmount()
  })

  it('searched from the section itself: the same, and it stays there', async () => {
    const { w, inControls } = show(true)
    await settle()
    await search('pad.trig')
    await open('pad.trig')
    expect(ringed(w, 'pad.trig')).toBe(true)
    await back()
    expect(settingsSearch.query).toBe('pad.trig')
    expect(inControls.value).toBe(true)
    w.unmount()
  })
})

describe('SettingsView, a result on «Cosa sincronizzare»', () => {
  it('rings its row, and one Back returns to the results', async () => {
    const { w } = show()
    await settle()
    await search('cloud.swifi')
    await open('cloud.swifi')
    expect(ringed(w, 'cloud.swifi')).toBe(true)
    expect(rowOf('cloud.swifi')!.contains(document.activeElement)).toBe(true)
    await back()
    expect(settingsSearch.query).toBe('cloud.swifi')
    expect(resultOf('cloud.swifi')).not.toBeNull()
    w.unmount()
  })
})
