// The Cloud section's games read (#404): the list is read when the section opens, and a read that
// was dropped (the list forgotten while it ran: another folder, a status that flipped) is made
// again, never left as a spinner with nothing running.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { i18n } from '@/i18n'
import type { CloudGame, CloudStatus } from '@/emu'
import { applyGame, cloud, forgetGames } from './cloudState'
import { needsGamesRead } from './cloudGames'
import { useCloudGames } from './useCloudGames'

const bridge = vi.hoisted(() => ({ status: vi.fn(), games: vi.fn(), report: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { cloud: { status: bridge.status, games: bridge.games } } }))
vi.mock('@/lib/errors', () => ({ reportError: bridge.report }))
vi.mock('@/composables/useToasts', () => ({ useToasts: () => ({ notify: vi.fn() }) }))
vi.mock('./useGameFileActions', () => ({
  useGameFileActions: () => ({ busy: () => false, act: vi.fn(), cancel: vi.fn() }),
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const signedIn = { signedIn: true } as CloudStatus
const offline = { code: 'cloudOffline' } as const
const game = (hex: string): CloudGame => ({
  id: `nds:${hex}` as CloudGame['id'],
  title: hex,
  console: 'nds',
  size: 1,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
})

/** Mounts a component that uses the composable, as the Cloud section's games list does. */
function mountGames() {
  return mount(
    defineComponent({
      setup() {
        useCloudGames()
        return () => h('div')
      },
    }),
    { global: { plugins: [i18n] } },
  )
}

const mounted: ReturnType<typeof mountGames>[] = []
beforeEach(() => {
  vi.clearAllMocks()
  bridge.games.mockReset()
  forgetGames()
  cloud.status = signedIn
})
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
})

describe('needsGamesRead', () => {
  const idle = { signedIn: true, loaded: false, loading: false, failed: false }

  it('asks for a read when nothing is loaded, running or failed', () => {
    expect(needsGamesRead(idle)).toBe(true)
  })

  it('does not while signed out, loaded, running, or failed (the list offers «Riprova»)', () => {
    expect(needsGamesRead({ ...idle, signedIn: false })).toBe(false)
    expect(needsGamesRead({ ...idle, loaded: true })).toBe(false)
    expect(needsGamesRead({ ...idle, loading: true })).toBe(false)
    expect(needsGamesRead({ ...idle, failed: true })).toBe(false)
  })
})

describe('useCloudGames', () => {
  it('reads the list when the section opens', async () => {
    bridge.games.mockResolvedValue([game('01')])
    mounted.push(mountGames())
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(1)
    expect(cloud.gamesLoaded).toBe(true)
    expect(cloud.games).toHaveLength(1)
  })

  it('reads again when the list was forgotten while the first read ran (no spinner for ever)', async () => {
    let first: (g: CloudGame[]) => void = () => {}
    bridge.games
      .mockReturnValueOnce(new Promise(r => (first = r)))
      .mockResolvedValueOnce([game('02')])
    mounted.push(mountGames())
    await flush()
    expect(cloud.gamesLoading).toBe(true)
    // The folder was found, or the sign-in flipped: the list is forgotten and the read dropped.
    forgetGames()
    first([game('old')])
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(2)
    expect(cloud.gamesLoaded).toBe(true)
    expect(cloud.games.map(g => g.title)).toEqual(['02'])
    expect(cloud.gamesLoading).toBe(false)
  })

  it('reads again when an action’s answer dropped the read before any list came', async () => {
    let first: (g: CloudGame[]) => void = () => {}
    bridge.games
      .mockReturnValueOnce(new Promise(r => (first = r)))
      .mockResolvedValueOnce([game('03')])
    mounted.push(mountGames())
    await flush()
    applyGame(game('09').id, null)
    first([])
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(2)
    expect(cloud.gamesLoaded).toBe(true)
  })

  it('ends with an error the list offers to try again when the read fails, and does not loop', async () => {
    bridge.games.mockRejectedValue(offline)
    mounted.push(mountGames())
    await flush()
    await flush()
    expect(bridge.games).toHaveBeenCalledTimes(1)
    expect(cloud.gamesLoaded).toBe(false)
    expect(cloud.gamesLoading).toBe(false)
    expect(cloud.gamesError).toEqual(offline)
  })

  it('reads nothing while signed out', async () => {
    cloud.status = { signedIn: false } as CloudStatus
    mounted.push(mountGames())
    await flush()
    expect(bridge.games).not.toHaveBeenCalled()
  })
})
