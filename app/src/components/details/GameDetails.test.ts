import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, markRaw, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { errorText } from '@/i18n/labels'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { library, unavailableError } from '@/lib/library'
import type { LibraryGame } from '@/emu'
import GameDetails from './GameDetails.vue'

const fake = vi.hoisted(() => ({
  ask: vi.fn(),
  resetAll: vi.fn(),
}))
// Only GameDetails' own work is under test: the bridge, the overrides and the tabs' panels are
// stand-ins (each panel has its own tests).
vi.mock('@/emu', () => ({ emu: { library: { setFlags: vi.fn() } } }))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => vi.fn() }))
vi.mock('@/composables/useSeparateGame', () => ({ useSeparateGame: () => vi.fn() }))
vi.mock('@/composables/useGameUnavailable', () => ({
  useGameUnavailable: () => ({ ask: fake.ask }),
}))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ device: ref('desktop'), touchDensity: ref(false) }),
}))
const { mode } = await vi.hoisted(async () => {
  const { reactive } = await import('vue')
  return { mode: reactive({ tv: false }) }
})
vi.mock('@/composables/useUiMode', () => ({ uiMode: mode }))
vi.mock('./useResumePoint', () => ({
  useResumePoint: () => ({ resume: ref(null), reload: vi.fn(async () => {}) }),
}))
const rows = ref<{ key: string }[]>([])
vi.mock('./useGameOverrides', () => ({
  useGameOverrides: () => ({ rows, pointer: ref(null), resetAll: fake.resetAll, reset: vi.fn() }),
}))

/** DetailsSettings' stand-in: its «Ripristina tutte» button, which the confirm takes away. */
const SettingsPanel = defineComponent({
  emits: ['resetAll'],
  setup(_, { emit }) {
    return () =>
      h('button', { 'data-test': 'reset-all', onClick: () => emit('resetAll') }, 'Reset all')
  },
})
const stub = { render: () => h('div') }

const game = {
  id: 'gba:abc',
  title: 'Pocket Quest',
  console: 'gba',
  colour: '#2f5d8a',
  cover: 'generated',
  coverUrl: null,
  available: true,
  favourite: false,
  hidden: false,
  folder: null,
  lastPlayed: null,
  playTimeSecs: 0,
  region: null,
} as unknown as LibraryGame

function show(g: LibraryGame) {
  library.games = markRaw([g])
  library.loaded = true
  return mount(GameDetails, {
    props: { id: g.id },
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: { [DS_TEXTS as symbol]: dsTexts },
      stubs: {
        DetailsSaves: stub,
        DetailsSettings: SettingsPanel,
        CheatsPanel: stub,
        DetailsFiles: stub,
        DetailsVersions: stub,
        CoverPicker: stub,
      },
    },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  fake.resetAll.mockReset().mockResolvedValue(undefined)
  i18n.global.locale.value = 'en'
  rows.value = [{ key: 'video.filter' }]
})
afterEach(() => {
  document.body.innerHTML = ''
})

const tab = (w: ReturnType<typeof show>, name: string) =>
  w.findAll('[role="tab"]').find(t => t.text() === name)!
/** Reka's tab trigger is chosen on the primary button's press. */
async function openSettings(w: ReturnType<typeof show>) {
  await tab(w, 'Settings').trigger('mousedown', { button: 0 })
  await flushPromises()
  expect(tab(w, 'Settings').attributes('aria-selected')).toBe('true')
}

describe('GameDetails', () => {
  it('its tabs and panel are the Kit’s `ed-page`, which takes the bare phone shell’s end room', async () => {
    const w = show(game)
    await flushPromises()
    const page = w.find('[data-slot="ed-page"]')
    expect(page.exists()).toBe(true)
    expect(page.find('[role="tablist"]').exists()).toBe(true)
    w.unmount()
  })

  it('a game that cannot start: the hero says why, and «Play» asks the way back', async () => {
    const gone = { ...game, available: false }
    const w = show(gone)
    await flushPromises()
    const why = errorText(unavailableError(gone, library.folders, 'unnamed'))
    expect(w.text()).toContain(why)
    const play = w.find('[data-slot="ed-hero__actions"] button')
    expect(play.attributes('aria-disabled')).toBeUndefined()
    await play.trigger('click')
    expect(fake.ask).toHaveBeenCalledWith(gone)
    w.unmount()
  })

  it('«Reset all» confirmed and no setting left: «Saves» is shown and has the focus', async () => {
    fake.resetAll.mockImplementation(async () => {
      rows.value = []
    })
    const w = show(game)
    await flushPromises()
    await openSettings(w)
    const button = w.find<HTMLElement>('[data-test="reset-all"]')
    button.element.focus()
    await button.trigger('click')
    await flushPromises()
    expect(fake.resetAll).toHaveBeenCalledTimes(1)
    const saves = tab(w, 'Saves').element
    expect(saves.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(saves)
    w.unmount()
  })

  it('«Reset all» that left a setting (the write failed): the tab and the focus stay', async () => {
    const w = show(game)
    await flushPromises()
    await openSettings(w)
    const button = w.find<HTMLElement>('[data-test="reset-all"]')
    button.element.focus()
    await button.trigger('click')
    await flushPromises()
    expect(tab(w, 'Settings').attributes('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(button.element)
    w.unmount()
  })

  it('TV: once the hero has scrolled away, the compact head names the game above the tabs', async () => {
    mode.tv = true
    const w = show(game)
    await flushPromises()
    const page = w.element as HTMLElement
    const hero = page.querySelector<HTMLElement>('[data-slot="ed-hero"]')!
    Object.defineProperty(hero, 'offsetHeight', { configurable: true, value: 300 })
    const head = () => w.find('[data-slot="ed-page__head"]')
    const bar = () => page.querySelector<HTMLElement>('[data-slot="ed-details__bar"]')!
    // At rest the tabs have no ground of their own (the haze runs behind them).
    expect(bar().dataset.stuck).toBeUndefined()
    page.scrollTop = 100
    await w.trigger('scroll')
    expect(bar().dataset.stuck).toBe('true')
    expect(head().exists()).toBe(false)
    page.scrollTop = 320
    await w.trigger('scroll')
    expect(head().text()).toContain('Pocket Quest')
    mode.tv = false
    w.unmount()
  })
})

describe('GameDetails in TV: A on «Cheats» (a03-108)', () => {
  it('with no code, goes to «Add a code»; with codes, stays on the tab', async () => {
    mode.tv = true
    const w = show(game)
    await flushPromises()
    const cheats = tab(w, 'Cheats')
    await cheats.trigger('mousedown', { button: 0 })
    await flushPromises()
    const panel = w.find('[role="tabpanel"]').element as HTMLElement
    const add = document.createElement('button')
    add.dataset.cheatAdd = ''
    const code = document.createElement('div')
    code.dataset.item = 'cheat'
    panel.append(code, add)
    const press = () => cheats.trigger('keydown', { key: 'Enter' })
    ;(cheats.element as HTMLElement).focus()
    await press()
    expect(document.activeElement).toBe(cheats.element)
    code.remove()
    await press()
    expect(document.activeElement).toBe(add)
    mode.tv = false
    w.unmount()
  })
})
