// A jump into Settings on the phone (the shell's `jumpTo`, its section slide bringing Settings in)
// arrives on its target at once: the list of pages is never drawn first, and no page of Settings
// slides in after the section's own slide (the owner's video: X03's «Leggi» showed the list for a
// moment, then «Novità» pushed in over it).
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { useNavHarness, settle } from '@/design-system/components/navHarness'
import { cloud } from '@/components/cloud/cloudState'
import SettingsView from './SettingsView.vue'

useNavHarness()

const entry = (key: string, page: string, kind: object = { type: 'toggle' }): SettingEntry =>
  ({
    key,
    page,
    kind,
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
  pages: ['cloud', 'audio', 'about'],
  groups: [
    { id: 'top', pages: ['cloud'], untitled: true, folded: false },
    { id: 'system', pages: ['audio', 'about'], untitled: false, folded: false },
  ],
  sections: [
    { page: 'cloud', id: 'account', keys: ['cloud.sgames'], untitled: false },
    { page: 'audio', id: 'audio', keys: ['audio.lat'], untitled: true },
    { page: 'about', id: 'about', keys: ['about.news'], untitled: true },
  ],
  entries: [
    entry('cloud.sgames', 'cloud', { type: 'action', style: 'button' }),
    entry('audio.lat', 'audio'),
    entry('about.news', 'about', { type: 'action', style: 'button' }),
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
      touchDensity: computed(() => true),
      device: computed(() => 'phone'),
    }),
  }
})

/** The pages drawn since the test started, each time one mounts. */
const mounted = vi.hoisted(() => [] as string[])
function stub(name: string) {
  return {
    default: defineComponent({
      name,
      inheritAttrs: false,
      setup() {
        mounted.push(name)
        return () => h('div', { 'data-stub': name })
      },
    }),
  }
}
vi.mock('./SettingsList.vue', () => stub('SettingsList'))
vi.mock('@/components/about/NewsPage.vue', () => stub('NewsPage'))
vi.mock('@/components/cloud/CloudSettingsPage.vue', () => stub('CloudSettingsPage'))
vi.mock('@/components/cloud/CloudGamesPage.vue', () => stub('CloudGamesPage'))

/** Every class a page slide put on an element while the view was shown (added, or taken off). */
function watchSlides() {
  const seen = new Set<string>()
  const note = (cls: string | null) =>
    cls
      ?.split(/\s+/)
      .filter(c => c.startsWith('ed-page-'))
      .forEach(c => seen.add(c))
  const observer = new MutationObserver(records => {
    for (const r of records) {
      note(r.oldValue)
      if (r.target instanceof Element) note(r.target.getAttribute('class'))
      r.addedNodes.forEach(n => n instanceof Element && note(n.getAttribute('class')))
    }
  })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
    attributeOldValue: true,
  })
  return { seen, stop: () => observer.disconnect() }
}

function show(props: Record<string, unknown>) {
  return mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return () => h(SettingsView, { game: null, ...props })
    }),
    {
      attachTo: document.body,
      // The real transitions: a page sliding in is what is looked for.
      global: {
        plugins: [i18n],
        provide: { [DS_TEXTS as symbol]: dsTexts },
        stubs: { transition: false },
      },
    },
  )
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  mounted.length = 0
  document.body.innerHTML = ''
  cloud.status = {
    signedIn: true,
    syncing: false,
    error: null,
    conflicts: [],
    pending: [],
    lastSync: null,
  } as unknown as typeof cloud.status
  cloud.statusChecked = true
})

describe('SettingsView, a jump arriving on the phone', () => {
  it.each([
    ['«Novità» (news)', { row: 'about.news', editRow: true }, 'NewsPage'],
    ['Audio, its row lit (audioSettings)', { row: 'audio.lat' }, null],
    [
      'Cloud › «Giochi su Google Drive» (cloudGames)',
      { startPage: 'cloud', sub: 'cloudGames' },
      'CloudGamesPage',
    ],
  ])('%s: the target at once, no list before it and no slide after', async (_, props, page) => {
    const slides = watchSlides()
    const w = show(props)
    await settle()
    await settle()
    slides.stop()
    expect(mounted).not.toContain('SettingsList')
    if (page) expect(document.querySelector(`[data-stub="${page}"]`)).not.toBeNull()
    else expect(document.querySelector('[data-setting-key="audio.lat"]')).not.toBeNull()
    expect([...slides.seen]).toEqual([])
    w.unmount()
  })
})
