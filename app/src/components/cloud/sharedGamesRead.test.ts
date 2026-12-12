// The games list is ONE read of Drive for every screen (#190): the Cloud section, the game
// details' «Sul cloud» row and «Gestisci lo spazio» all go through `ensureGames`, so opening them
// together (or one after the other while the list is fresh) costs one `cloud_games` call, never
// one per screen and never one per row. A second test keeps the call to Drive in cloudState.ts.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { i18n } from '@/i18n'
import type { CloudGame, CloudStatus, LibraryGame } from '@/emu'
import GameDriveFile from '@/components/details/GameDriveFile.vue'
import { useStorage } from '@/components/storage/useStorage'
import { cloud, ensureGames, forgetGames } from './cloudState'
import { useCloudGames } from './useCloudGames'

const bridge = vi.hoisted(() => ({
  status: vi.fn(),
  games: vi.fn(),
  breakdown: vi.fn(),
  report: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    cloud: { status: bridge.status, games: bridge.games },
    storage: { breakdown: bridge.breakdown },
  },
}))
vi.mock('@/lib/errors', () => ({ reportError: bridge.report, ignore: vi.fn() }))
vi.mock('@/lib/library', () => ({ library: { games: [] }, reloadLibrary: vi.fn() }))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn() }),
  useErrorSink: () => vi.fn(),
}))
vi.mock('./useGameFileActions', () => ({
  useGameFileActions: () => ({ busy: () => false, act: vi.fn(), cancel: vi.fn() }),
  gameTransfer: () => null,
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const row = (hex: string): CloudGame => ({
  id: `gba:${hex}` as CloudGame['id'],
  title: hex,
  console: 'gba',
  size: 1,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
})
const details = { id: 'gba:01', title: '01' } as LibraryGame

const CloudSection = defineComponent({
  setup() {
    useCloudGames()
    return () => h('div')
  },
})
const SpacePage = defineComponent({
  setup() {
    useStorage()
    return () => h('div')
  },
})

const mounted: ReturnType<typeof mount>[] = []
const open = (component: Parameters<typeof mount>[0], props?: Record<string, unknown>) =>
  mounted.push(mount(component, { props, global: { plugins: [i18n] } }))

beforeEach(() => {
  vi.clearAllMocks()
  bridge.games.mockReset().mockResolvedValue([row('01'), row('02')])
  bridge.breakdown.mockResolvedValue({ games: [] })
  forgetGames()
  cloud.status = { signedIn: true } as CloudStatus
})
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
})

describe('the games list is read from Drive once for every screen', () => {
  it('opened together, the three screens share the one read running', async () => {
    open(CloudSection)
    open(GameDriveFile, { game: details })
    open(SpacePage)
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(1)
    expect(cloud.games).toHaveLength(2)
  })

  it('opened one after the other while the list is fresh, they read it no more', async () => {
    open(CloudSection)
    await flush()
    open(SpacePage)
    open(GameDriveFile, { game: details })
    await ensureGames()
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(1)
  })

  it('reads again only when the list is older than its age, for whichever screen opens', async () => {
    open(CloudSection)
    await flush()
    await ensureGames(Date.now() + 10 * 60_000)
    expect(bridge.games).toHaveBeenCalledTimes(2)
  })
})

describe('the call to Drive', () => {
  // A new screen that asked Drive on its own would read the list once more per screen: it goes
  // through `ensureGames` / `loadGames` (cloudState.ts), the only file that may call it.
  const sources = import.meta.glob<string>('/src/**/*.{ts,vue}', {
    query: '?raw',
    import: 'default',
    eager: true,
  })

  it('is made by cloudState.ts alone (emu.ts only declares it)', () => {
    const callers = Object.entries(sources)
      .filter(([path]) => !path.endsWith('.test.ts') && !path.endsWith('/emu.ts'))
      .filter(([, text]) => /cloud\.games\s*\(/.test(text))
      .map(([path]) => path)
    expect(callers).toEqual(['/src/components/cloud/cloudState.ts'])
  })
})
