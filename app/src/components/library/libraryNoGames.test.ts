// LibraryView with no game on this device (E02 / L02): which of the two empty states, never before
// Drive has answered.
import { enableAutoUnmount, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markRaw, nextTick } from 'vue'
import type { CloudGame, CloudStatus } from '@/emu'
import { cloud, forgetGames } from '@/components/cloud/cloudState'
import type { LibraryGame } from '@/emu'
import { Progress } from '@/design-system/components/progress'
import { SectionPage } from '@/design-system/components/section-page'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import LibraryDriveEmpty from './LibraryDriveEmpty.vue'
import LibraryEmpty from './LibraryEmpty.vue'
import AddGamesMenu from './AddGamesMenu.vue'
import LibraryView from './LibraryView.vue'

vi.mock('@/emu', () => ({ emu: {} }))
const shell = vi.hoisted(() => ({ phone: false, action: (): unknown => null }))
vi.mock('@/composables/useDeviceLayout', async () => {
  const { computed } = await import('vue')
  return { useDeviceLayout: () => ({ touchDensity: computed(() => shell.phone) }) }
})
vi.mock('@/components/shell/usePageAction', () => ({
  usePageAction: (action: () => unknown) => (shell.action = action),
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn() }),
  useErrorSink: () => vi.fn(),
}))
vi.mock('@/composables/useGameUnavailable', () => ({
  useGameUnavailable: () => ({ ask: vi.fn() }),
}))
vi.mock('@/composables/useAddGames', () => ({
  useAddGames: () => ({ busy: { value: null }, addFolder: vi.fn(), addFiles: vi.fn() }),
}))
vi.mock('./useLibrarySort', () => ({
  useLibrarySort: () => ({ sort: { value: 'name' }, setSort: vi.fn(), resetSort: vi.fn() }),
}))
vi.mock('./useGamesView', () => ({
  useGamesView: () => ({ view: { value: 'grid' }, setView: vi.fn() }),
}))
vi.mock('@/components/cloud/useCloudGames', () => ({
  useCloudGames: () => ({ busy: () => false, act: vi.fn(), cancel: vi.fn() }),
}))

const drive: CloudGame = {
  id: 'gba:01' as CloudGame['id'],
  title: 'Coral Orbit',
  console: 'gba',
  size: 1,
  state: 'driveOnly',
  here: false,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
}

const signedIn = (on: boolean) => ({ signedIn: on }) as CloudStatus

const show = () =>
  shallowMount(LibraryView, {
    props: { returnTo: null, showHidden: false },
    global: { plugins: [i18n], stubs: { SectionPage: false } },
  })
/** Which of the states of a library with no game here is on screen. */
const states = (w: ReturnType<typeof show>) => ({
  reading: w.findComponent(Progress).exists(),
  e02: w.findComponent(LibraryDriveEmpty).exists(),
  l02: w.findComponent(LibraryEmpty).exists(),
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  shell.phone = false
  library.loaded = true
  library.games = []
  cloud.status = null
  cloud.statusChecked = false
  forgetGames()
})

describe('LibraryView with no game on this device', () => {
  it('shows neither empty state before Drive has answered', async () => {
    const w = show()
    expect(w.findComponent(SectionPage).exists()).toBe(true)
    expect(states(w)).toEqual({ reading: false, e02: false, l02: false })
    cloud.status = signedIn(true)
    cloud.statusChecked = true
    await nextTick()
    expect(states(w)).toEqual({ reading: true, e02: false, l02: false })
    cloud.games = markRaw([drive])
    cloud.gamesLoaded = true
    await nextTick()
    expect(states(w)).toEqual({ reading: false, e02: true, l02: false })
  })

  it('shows the local empty state when Drive cannot be read, or signed out', async () => {
    cloud.status = signedIn(true)
    cloud.statusChecked = true
    const w = show()
    cloud.gamesError = { code: 'cloudOffline' }
    await nextTick()
    expect(states(w)).toEqual({ reading: false, e02: false, l02: true })
    cloud.status = signedIn(false)
    cloud.gamesError = null
    await nextTick()
    expect(states(w)).toEqual({ reading: false, e02: false, l02: true })
  })
})

describe('LibraryView in E02', () => {
  const e02 = () => {
    cloud.status = signedIn(true)
    cloud.statusChecked = true
    cloud.games = markRaw([drive])
    cloud.gamesLoaded = true
  }

  it('keeps «Aggiungi giochi…» in the head, and its «+» in the phone’s bar', () => {
    e02()
    expect(show().findComponent(AddGamesMenu).exists()).toBe(true)
    shell.phone = true
    show()
    expect(shell.action()).not.toBeNull()
  })

  it('lists no game the user hid', () => {
    e02()
    library.games = [{ id: drive.id, hidden: true, available: false } as LibraryGame]
    const w = show()
    expect(states(w)).toEqual({ reading: false, e02: false, l02: true })
  })

  it('leaves both ways to L02 itself with nothing on Drive', () => {
    cloud.status = signedIn(false)
    cloud.statusChecked = true
    expect(show().findComponent(AddGamesMenu).exists()).toBe(false)
    shell.phone = true
    show()
    expect(shell.action()).toBeNull()
  })
})
