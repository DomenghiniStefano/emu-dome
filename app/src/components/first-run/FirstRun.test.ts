import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { dispatchNav } from '@/nav'
import { WAKE_MS } from '@/design-system/brand/domiWake'
import { track, useNavHarness, settle } from '@/design-system/components/navHarness'
import FirstRun from './FirstRun.vue'

const bridge = vi.hoisted(() => ({
  done: vi.fn(),
  addFolder: vi.fn(),
  addFiles: vi.fn(),
  mode: { tv: false },
  unlisten: () => Promise.resolve(() => {}),
  /** The pad the mocked tester has (set by the test: a controller connecting or leaving). */
  pad: null as { value: unknown } | null,
  splashGone: vi.fn(),
}))
vi.mock('@/lib/theme', () => ({ splashGone: bridge.splashGone }))
vi.mock('@/emu', () => ({
  emu: {
    firstRun: { done: bridge.done },
    controls: { pads: async () => [], watch: async () => {}, onPadState: bridge.unlisten },
    onGamepadConnected: bridge.unlisten,
    onGamepadDisconnected: bridge.unlisten,
    settings: { set: async () => {} },
  },
}))
vi.mock('@/lib/settingsModel', () => ({
  GLOBAL: { level: 'global' },
  readSetting: async () => undefined,
  loadSchema: async () => ({ device: 'desktop' }),
}))
vi.mock('@/composables/useSettingsChanged', () => ({ onSettingsChanged: bridge.unlisten }))
vi.mock('@/composables/useAddGames', () => ({
  useAddGames: () => ({ busy: ref(null), addFolder: bridge.addFolder, addFiles: bridge.addFiles }),
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: bridge.mode }))
vi.mock('./usePadTester', () => ({
  usePadTester: () => {
    const pad = ref(null)
    bridge.pad = pad
    return {
      pad,
      ab: ref('nintendo'),
      held: ref([]),
      last: ref(undefined),
      testing: ref(false),
      startTest: () => {},
      stopTest: () => {},
      load: async () => {},
      setAb: async () => {},
      onPadState: () => {},
      listen: () => {},
    }
  },
}))
const PAD = { id: 1, name: 'Pad', family: 'xbox', vendor: 0, product: 0, battery: null }

useNavHarness()

const title = () => document.querySelector('h1')?.textContent?.trim()
const focused = () => document.activeElement?.textContent?.trim()
const press = (words: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === words)

async function start() {
  const w = track(mount(FirstRun, { global: { plugins: [i18n] }, attachTo: document.body }))
  await settle()
  vi.advanceTimersByTime(WAKE_MS + 100) // the splash
  await settle()
  return w
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  })
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.mode.tv = false
  bridge.done.mockResolvedValue(undefined)
  Object.assign(library, reactive({ games: [], folders: [], scanning: false, progress: null }))
})
afterEach(() => vi.useRealTimers())

describe('FirstRun', () => {
  it('opens on the splash, hands the system bars over at its end, then the welcome with the focus on «Continue»', async () => {
    const w = track(mount(FirstRun, { global: { plugins: [i18n] }, attachTo: document.body }))
    await settle()
    expect(document.querySelector('[data-slot="ed-splash"]')).not.toBeNull()
    expect(title()).toBeUndefined()
    expect(bridge.splashGone).not.toHaveBeenCalled()
    vi.advanceTimersByTime(WAKE_MS + 100) // the splash
    await settle()
    expect(bridge.splashGone).toHaveBeenCalledOnce()
    expect(title()).toBe('Meet EmuDome')
    expect(focused()).toBe('Continue')
    w.unmount()
  })

  it('«Skip the introduction» goes to step 1, and B back to «In game», then on with A', async () => {
    await start()
    press('Skip the introduction')?.click()
    await settle()
    expect(title()).toBe('Where do you keep your games?')
    expect(focused()).toBe('Choose a folder…')
    dispatchNav('back')
    await settle()
    expect(title()).toBe('In game')
    expect(focused()).toBe('Continue')
  })

  it('B on the welcome stays there; step 1 picks a folder from its High', async () => {
    await start()
    dispatchNav('back')
    await settle()
    expect(title()).toBe('Meet EmuDome')
    press('Skip the introduction')?.click()
    await settle()
    press('Choose a folder…')?.click()
    expect(bridge.addFolder).toHaveBeenCalledOnce()
    // Quiet, for the folders a picker refuses (Android: Download).
    press('Choose files…')?.click()
    expect(bridge.addFiles).toHaveBeenCalledOnce()
  })

  it('without games: step 1 «Skip», the controller, then «All set» and the library', async () => {
    const w = await start()
    press('Skip the introduction')?.click()
    await settle()
    press('Skip')?.click()
    await settle()
    expect(title()).toBe('Do you have a controller?')
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('All set')
    press('Go to the Library')?.click()
    await settle()
    expect(bridge.done).toHaveBeenCalledOnce()
    expect(w.emitted('done')).toHaveLength(1)
  })

  it('a controller connecting on step 2 takes the focus to the chosen A/B card; leaving, to «Continue»', async () => {
    await start()
    press('Skip the introduction')?.click()
    await settle()
    press('Skip')?.click()
    await settle()
    expect(focused()).toBe('Continue')
    bridge.pad!.value = PAD
    await settle()
    expect(title()).toBe('Where do you want A and B?')
    expect(document.activeElement?.getAttribute('role')).toBe('radio')
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(focused()).toContain('A on the right')
    bridge.pad!.value = null
    await settle()
    expect(title()).toBe('Do you have a controller?')
    expect(focused()).toBe('Continue')
  })

  it('on step 2, B and Esc go back with no controller; with one, B is a button to try', async () => {
    await start()
    press('Skip the introduction')?.click()
    await settle()
    press('Skip')?.click()
    await settle()
    bridge.pad!.value = PAD
    await settle()
    dispatchNav('back')
    await settle()
    expect(title()).toBe('Where do you want A and B?')
    bridge.pad!.value = null
    await settle()
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
    )
    await settle()
    expect(title()).toBe('Where do you keep your games?')
  })

  it('going on while the search runs keeps the saves step (its picks waiting) and never says «no games»', async () => {
    Object.assign(library, { scanning: true, progress: { checked: 9, found: 4 } })
    await start()
    press('Skip the introduction')?.click()
    await settle()
    expect(title()).toBe('Searching')
    press('Continue')?.click()
    await settle()
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('Do you have saves from another emulator?')
    const picks = [...document.querySelectorAll('button')].filter(b =>
      b.textContent?.includes('Choose a folder…'),
    )
    expect(picks).toHaveLength(2)
    for (const b of picks) expect(b.getAttribute('aria-disabled')).toBe('true')
    expect(document.body.textContent).toContain(i18n.global.t('firstRun.saves.waitSearch'))
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('All set')
    expect(document.body.textContent).toContain('The games search goes on. 4 games found so far.')
    expect(document.body.textContent).not.toContain('No games in the Library')
  })

  it('step 1 follows the library: a folder with no game offers another; games found, the saves step', async () => {
    const folder = { path: 'G', name: 'G', title: 'G', picked: true, access: 'reachable' }
    Object.assign(library, { folders: [folder] })
    await start()
    press('Skip the introduction')?.click()
    await settle()
    expect(title()).toBe('No games found')
    expect(focused()).toBe('Choose another folder…')
    expect(press('Skip')).toBeDefined()
    Object.assign(library, {
      games: [{ id: 'gba:1', console: 'gba', path: 'G/a.gba', title: 'A', hidden: false }],
    })
    await settle()
    expect(title()).toBe('1 game found')
    expect(focused()).toBe('Continue')
    press('Continue')?.click()
    await settle()
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('Do you have saves from another emulator?')
    press('Continue')?.click()
    await settle()
    expect(document.body.textContent).toContain('1 game in the Library.')
  })

  it('in TV the splash is all: then the first run is recorded and the library shows', async () => {
    bridge.mode.tv = true
    const w = await start()
    expect(title()).toBeUndefined()
    expect(bridge.done).toHaveBeenCalledOnce()
    expect(w.emitted('done')).toHaveLength(1)
  })
})
