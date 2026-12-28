import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { dispatchNav } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import FirstRun from './FirstRun.vue'

const bridge = vi.hoisted(() => ({
  done: vi.fn(),
  addFolder: vi.fn(),
  mode: { tv: false },
  unlisten: () => Promise.resolve(() => {}),
}))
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
  useAddGames: () => ({ busy: ref(null), addFolder: bridge.addFolder }),
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: bridge.mode }))
vi.mock('./usePadTester', () => ({
  usePadTester: () => ({
    pad: ref(null),
    ab: ref('nintendo'),
    held: ref([]),
    last: ref(undefined),
    load: async () => {},
    setAb: async () => {},
    onPadState: () => {},
    listen: () => {},
  }),
}))

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const title = () => document.querySelector('h1')?.textContent?.trim()
const focused = () => document.activeElement?.textContent?.trim()
const press = (words: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === words)

async function start() {
  const w = track(mount(FirstRun, { global: { plugins: [i18n] }, attachTo: document.body }))
  await settle()
  vi.advanceTimersByTime(1800)
  await settle()
  return w
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.mode.tv = false
  bridge.done.mockResolvedValue(undefined)
  Object.assign(library, reactive({ games: [], folders: [], scanning: false, progress: null }))
})
afterEach(() => vi.useRealTimers())

describe('FirstRun', () => {
  it('opens on the splash, then the welcome with the focus on «Continue»', async () => {
    const w = track(mount(FirstRun, { global: { plugins: [i18n] }, attachTo: document.body }))
    await settle()
    expect(document.querySelector('[data-slot="ed-splash"]')).not.toBeNull()
    expect(title()).toBeUndefined()
    vi.advanceTimersByTime(1800)
    await settle()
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
  })

  it('without games: step 1 «Skip», the controller, then «All set» and the library', async () => {
    const w = await start()
    press('Skip the introduction')?.click()
    await settle()
    press('Skip')?.click()
    await settle()
    expect(title()).toBe('Do you have a controller?')
    dispatchNav('back')
    await settle()
    // B is a button to try on the controller step: it does not go back.
    expect(title()).toBe('Do you have a controller?')
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('All set')
    press('Go to the Library')?.click()
    await settle()
    expect(bridge.done).toHaveBeenCalledOnce()
    expect(w.emitted('done')).toHaveLength(1)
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
    expect(document.body.textContent).toContain('once the games search is over')
    press('Continue')?.click()
    await settle()
    expect(title()).toBe('All set')
    expect(document.body.textContent).toContain('The games search goes on. 4 games found so far.')
    expect(document.body.textContent).not.toContain('No games in the Library')
  })

  it('in TV the splash is all: then the first run is recorded and the library shows', async () => {
    bridge.mode.tv = true
    const w = await start()
    expect(title()).toBeUndefined()
    expect(bridge.done).toHaveBeenCalledOnce()
    expect(w.emitted('done')).toHaveLength(1)
  })
})
