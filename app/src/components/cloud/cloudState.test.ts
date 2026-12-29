// The sync as the interface holds it: a failure told once while it lasts, the transfer running
// until it is done, G04's questions (a newer one for the same game replaces the older), G05 before an open
// (asked only while signed in, never blocking on a failed check, an answer for the newest
// question only), and the newest status answer winning.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloudGame, CloudGameConflict, CloudProgress, CloudStatus, GameId } from '@/emu'
import {
  answerInUse,
  answerWait,
  applyGame,
  applyProgress,
  applyPush,
  applyStatus,
  askConflict,
  askInUse,
  clearToLaunch,
  cloud,
  doubtSignedOut,
  dropConflict,
  ensureGames,
  coverStatusError,
  failCloud,
  forgetGames,
  inUseToAsk,
  loadGames,
  loadStatus,
  pushProgress,
  retryPush,
  signInState,
  userAction,
} from './cloudState'
import { POLL_MS } from './launchWait'

const bridge = vi.hoisted(() => ({
  status: vi.fn(),
  launchCheck: vi.fn(),
  skipNextPull: vi.fn(),
  gamePush: vi.fn(),
  games: vi.fn(),
  report: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    cloud: {
      status: bridge.status,
      launchCheck: bridge.launchCheck,
      skipNextPull: bridge.skipNextPull,
      gamePush: bridge.gamePush,
      games: bridge.games,
    },
  },
}))
vi.mock('@/lib/errors', () => ({ reportError: bridge.report }))

const id = (hex: string) => `nds:${hex}` as GameId
const status = (over: Partial<CloudStatus> = {}): CloudStatus => ({
  configured: true,
  supported: true,
  signedIn: true,
  account: null,
  quota: null,
  emudomeBytes: null,
  syncing: false,
  lastSync: null,
  syncedGames: 0,
  conflicts: [],
  pending: [],
  error: null,
  folder: null,
  chooseFolder: false,
  opensLinks: true,
  ...over,
})
const offline = { code: 'cloudOffline' } as const
const conflict = (hex: string, title = 'T'): CloudGameConflict => ({
  id: id(hex),
  title,
  files: [],
  local: { device: null, modified: 1, playTime: null, size: 1, thumb: null },
  remote: { device: 'Phone', modified: 2, playTime: null, size: 1, thumb: null },
})
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(() => {
  vi.clearAllMocks()
  applyStatus(status())
  bridge.report.mockClear()
  cloud.conflicts = []
  cloud.progress = null
  cloud.transfers = {}
  cloud.pushes = {}
  if (cloud.inUse) answerInUse('cancel')
  answerWait('cancel')
  cloud.pushBars = []
})

describe('failures', () => {
  it('tells a status failure once while it lasts, and again after it cleared', () => {
    applyStatus(status({ error: offline }))
    applyStatus(status({ error: offline, syncing: true }))
    expect(bridge.report).toHaveBeenCalledTimes(1)
    applyStatus(status())
    applyStatus(status({ error: offline }))
    expect(bridge.report).toHaveBeenCalledTimes(2)
  })

  it('does not tell a command’s failure the status already told', () => {
    applyStatus(status({ error: offline }))
    failCloud(offline)
    expect(bridge.report).toHaveBeenCalledTimes(1)
    failCloud({ code: 'saveGameOpen' })
    expect(bridge.report).toHaveBeenCalledTimes(2)
  })
})

describe('user actions', () => {
  // The owner pressed «Carica» again after a failed upload and nothing happened: the failure was
  // the one the status already told, so neither the status nor the command's rejection said it.
  const unreadable = {
    code: 'romUnreadable',
    params: { file: 'Kirby.gba', path: 'content://x/Kirby.gba', cause: 'notFound' },
  } as const

  async function failedUpload() {
    return userAction(async () => {
      // As the backend does: the status meets the failure before the command answers.
      applyStatus(status({ syncing: true }))
      applyStatus(status({ error: unreadable, syncing: true }))
      throw unreadable
    })
  }

  it('tells every attempt’s failure, once each, the same failure again included', async () => {
    expect(await failedUpload()).toBe(false)
    expect(bridge.report).toHaveBeenCalledTimes(1)
    expect(await failedUpload()).toBe(false)
    expect(bridge.report).toHaveBeenCalledTimes(2)
    expect(bridge.report).toHaveBeenLastCalledWith(unreadable)
  })

  it('a late status with the same failure tells nothing more', async () => {
    await failedUpload()
    applyStatus(status({ error: unreadable }))
    expect(bridge.report).toHaveBeenCalledTimes(1)
  })

  it('answers true when it went through, and tells nothing', async () => {
    expect(await userAction(async () => applyStatus(status({ lastSync: 5 })))).toBe(true)
    expect(bridge.report).not.toHaveBeenCalled()
  })

  it('a failure met meanwhile by something else is told once the action went through', async () => {
    const ok = await userAction(async () => applyStatus(status({ error: offline })))
    expect(ok).toBe(true)
    expect(bridge.report).toHaveBeenCalledTimes(1)
    expect(bridge.report).toHaveBeenCalledWith(offline)
  })

  it('the background keeps its rule: the same failure is told once while it lasts', () => {
    applyStatus(status({ error: offline }))
    failCloud(offline)
    applyStatus(status({ error: offline }))
    expect(bridge.report).toHaveBeenCalledTimes(1)
  })
})

describe('the status card on screen (one message per state)', () => {
  let leave: () => void
  // Braces: a function returned from beforeEach is run again as its cleanup.
  beforeEach(() => {
    leave = coverStatusError()
  })
  afterEach(() => leave())

  it('a failure the card shows is no toast, another one is', () => {
    applyStatus(status({ error: offline }))
    failCloud(offline)
    expect(bridge.report).not.toHaveBeenCalled()
    failCloud({ code: 'saveGameOpen' })
    expect(bridge.report).toHaveBeenCalledTimes(1)
  })

  it('an action that turns the card to the failure says nothing more', async () => {
    await userAction(async () => {
      applyStatus(status({ error: offline }))
      throw offline
    })
    expect(bridge.report).not.toHaveBeenCalled()
  })

  it('an action failing as the card already says is told: nothing would change', async () => {
    applyStatus(status({ error: offline }))
    await userAction(() => Promise.reject(offline))
    expect(bridge.report).toHaveBeenCalledTimes(1)
  })

  it('a card saying what moves instead of the failure silences nothing', () => {
    applyStatus(status({ error: offline, syncing: true }))
    expect(bridge.report).toHaveBeenCalledExactlyOnceWith(offline)
    bridge.report.mockClear()
    failCloud({ code: 'cloudAccessExpired' })
    applyStatus(status({ error: offline, syncing: false }))
    failCloud(offline)
    expect(bridge.report).toHaveBeenCalledTimes(1)
  })

  it('once the card is gone the failure is a toast again', () => {
    leave()
    applyStatus(status({ error: offline }))
    expect(bridge.report).toHaveBeenCalledTimes(1)
    leave = () => {}
  })
})

describe('the status', () => {
  it('drops a status answer older than an event', async () => {
    let answer: (s: CloudStatus) => void = () => {}
    bridge.status.mockReturnValue(new Promise(r => (answer = r)))
    const load = loadStatus()
    applyStatus(status({ syncing: true }))
    answer(status({ signedIn: false }))
    await load
    expect(cloud.status?.syncing).toBe(true)
    expect(cloud.status?.signedIn).toBe(true)
  })
})

describe('the sign-in state (#403)', () => {
  const state = () => signInState(cloud.status, cloud.statusChecked)

  it('is unknown with no status, and a signed-in status is trusted at once', () => {
    expect(signInState(null, false)).toBe('unknown')
    expect(signInState(null, true)).toBe('unknown')
    expect(signInState(status(), false)).toBe('in')
    expect(signInState(status({ signedIn: false }), false)).toBe('unknown')
    expect(signInState(status({ signedIn: false }), true)).toBe('out')
  })

  it('does not take a signed-out event for the truth: unknown, then the command’s answer', async () => {
    let answer: (s: CloudStatus) => void = () => {}
    bridge.status.mockReturnValue(new Promise(r => (answer = r)))
    // Signed in, then an event that says signed out (the app just came back from a game).
    applyStatus(status({ signedIn: false }))
    expect(state()).toBe('unknown')
    // The credential store says it is still signed in.
    answer(status())
    await flush()
    expect(state()).toBe('in')
  })

  it('settles on signed out once the command confirmed it', async () => {
    bridge.status.mockResolvedValue(status({ signedIn: false }))
    applyStatus(status({ signedIn: false }))
    expect(state()).toBe('unknown')
    await flush()
    expect(state()).toBe('out')
    // Known now: another signed-out event changes nothing and asks nothing.
    bridge.status.mockClear()
    applyStatus(status({ signedIn: false, syncing: true }))
    expect(state()).toBe('out')
    expect(bridge.status).not.toHaveBeenCalled()
  })

  it('believes «Esci» at once: its own answer is the confirmation', () => {
    applyStatus(status({ signedIn: false }), true)
    expect(state()).toBe('out')
    expect(bridge.status).not.toHaveBeenCalled()
  })

  it('reads again when a newer event overtakes the answer that was coming', async () => {
    let first: (s: CloudStatus) => void = () => {}
    let second: (s: CloudStatus) => void = () => {}
    bridge.status
      .mockReturnValueOnce(new Promise(r => (first = r)))
      .mockReturnValueOnce(new Promise(r => (second = r)))
    applyStatus(status({ signedIn: false }))
    // A second doubtful event: the first read is dropped as older, a new one starts.
    applyStatus(status({ signedIn: false, syncing: true }))
    first(status({ signedIn: false }))
    await flush()
    expect(state()).toBe('unknown')
    second(status({ signedIn: false }))
    await flush()
    expect(state()).toBe('out')
  })

  it('opening the section doubts a signed-out look and reads it again; signed in stays', async () => {
    applyStatus(status({ signedIn: false }), true)
    expect(state()).toBe('out')
    doubtSignedOut()
    expect(state()).toBe('unknown')
    bridge.status.mockResolvedValue(status())
    await loadStatus()
    expect(state()).toBe('in')
    doubtSignedOut()
    expect(state()).toBe('in')
  })

  it('a read that fails does not leave the screen waiting for ever', async () => {
    applyStatus(status({ signedIn: false }), true)
    doubtSignedOut()
    bridge.status.mockRejectedValue(offline)
    await expect(loadStatus()).rejects.toEqual(offline)
    expect(state()).toBe('out')
  })
})

describe('transfers', () => {
  it('keeps the transfer running until it is done', () => {
    applyProgress({
      phase: 'pushing',
      game: id('01'),
      title: null,
      cancellable: false,
      done: 0,
      total: 10,
      step: null,
      steps: null,
    })
    expect(cloud.progress?.phase).toBe('pushing')
    applyProgress({
      phase: 'done',
      game: id('01'),
      title: null,
      cancellable: false,
      done: 0,
      total: 0,
      step: null,
      steps: null,
    })
    expect(cloud.progress).toBeNull()
    expect(pushProgress(id('01'))).toBeNull()
  })

  it('keeps a game file’s progress through other transfers, until its own end', () => {
    // «Carica» running while a push and a sync come and go: the row's bar never leaves.
    const line = (over: Partial<CloudProgress>): CloudProgress => ({
      phase: 'uploading',
      game: id('01'),
      title: null,
      cancellable: true,
      done: 0,
      total: 100,
      step: null,
      steps: null,
      ...over,
    })
    applyProgress(line({ done: 10 }))
    applyProgress(line({ phase: 'pushing', game: id('02'), cancellable: false }))
    applyProgress(line({ phase: 'done', game: id('02') }))
    applyProgress(line({ phase: 'syncing', game: null }))
    applyProgress(line({ phase: 'done', game: null }))
    expect(cloud.transfers[id('01')]?.done).toBe(10)
    applyProgress(line({ done: 40 }))
    applyProgress(line({ phase: 'downloading', game: id('03'), done: 5 }))
    expect(cloud.transfers[id('01')]?.done).toBe(40)
    expect(cloud.transfers[id('03')]?.done).toBe(5)
    applyProgress(line({ phase: 'done' }))
    expect(cloud.transfers[id('01')]).toBeUndefined()
    expect(cloud.transfers[id('03')]?.done).toBe(5)
  })

  it('keeps a push’s progress for its bar through other transfers, until its own end (#237)', () => {
    // A closed game's saves going up while a game file goes up or down: the push's bar keeps
    // its own bytes, not the other transfer's (nor nothing once that one ended).
    const line = (over: Partial<CloudProgress>): CloudProgress => ({
      phase: 'pushing',
      game: id('01'),
      title: null,
      cancellable: false,
      done: 0,
      total: 100,
      step: null,
      steps: null,
      ...over,
    })
    applyProgress(line({ done: 10 }))
    applyProgress(line({ phase: 'uploading', game: id('02'), cancellable: true, done: 3 }))
    expect(pushProgress(id('01'))?.done).toBe(10)
    applyProgress(line({ phase: 'done', game: id('02') }))
    expect(pushProgress(id('01'))?.done).toBe(10)
    applyProgress(line({ done: 40 }))
    expect(pushProgress(id('01'))?.done).toBe(40)
    expect(pushProgress(id('02'))).toBeNull()
    applyProgress(line({ phase: 'done' }))
    expect(pushProgress(id('01'))).toBeNull()
  })
})

describe('games', () => {
  it('replaces a row with the command’s answer, or adds it', () => {
    cloud.games = []
    const row: CloudGame = {
      id: id('01'),
      title: 'A',
      console: 'nds',
      size: 1,
      state: 'localOnly',
      here: true,
      onDrive: false,
      savesOnDrive: false,
      devices: [],
    }
    applyGame(row.id, row)
    applyGame(row.id, { ...row, state: 'both', onDrive: true })
    expect(cloud.games).toEqual([{ ...row, state: 'both', onDrive: true }])
    // Nothing of it left to list (taken off Drive, not here).
    applyGame(row.id, null)
    expect(cloud.games).toEqual([])
  })
})

describe('one read of Drive for every screen', () => {
  beforeEach(() => {
    forgetGames()
    bridge.games.mockReset()
  })

  it('reads once, then serves the last list while it is fresh', async () => {
    bridge.games.mockResolvedValue([])
    await ensureGames()
    await ensureGames(Date.now() + 60_000)
    expect(bridge.games).toHaveBeenCalledTimes(1)
    // Older than a few minutes: read again.
    await ensureGames(Date.now() + 10 * 60_000)
    expect(bridge.games).toHaveBeenCalledTimes(2)
  })

  it('joins the read running instead of starting another', async () => {
    let answer: (g: CloudGame[]) => void = () => {}
    bridge.games.mockReturnValue(new Promise(r => (answer = r)))
    const first = ensureGames()
    const second = ensureGames()
    const third = loadGames()
    answer([])
    await Promise.all([first, second, third])
    expect(bridge.games).toHaveBeenCalledTimes(1)
  })

  it('forgets the list (signed out, another folder): the next screen reads again', async () => {
    bridge.games.mockResolvedValue([])
    await ensureGames()
    forgetGames()
    expect(cloud.gamesLoaded).toBe(false)
    await ensureGames()
    expect(bridge.games).toHaveBeenCalledTimes(2)
  })

  it('drops an answer that comes after the list was forgotten', async () => {
    let answer: (g: CloudGame[]) => void = () => {}
    bridge.games.mockReturnValue(new Promise(r => (answer = r)))
    const load = loadGames()
    forgetGames()
    answer([
      {
        id: id('0a'),
        title: 'Old account',
        console: 'nds',
        size: 1,
        state: 'both',
        here: true,
        onDrive: true,
        savesOnDrive: false,
        devices: [],
      },
    ])
    await load
    expect(cloud.games).toEqual([])
    expect(cloud.gamesLoaded).toBe(false)
  })
})

describe('reading the games', () => {
  it('keeps the rows while they are read again, and says it is reading', async () => {
    cloud.gamesLoaded = false
    cloud.gamesError = null
    let answer: (g: CloudGame[]) => void = () => {}
    bridge.games.mockReturnValue(new Promise(r => (answer = r)))
    const load = loadGames()
    expect(cloud.gamesLoading).toBe(true)
    answer([])
    await load
    expect(cloud.gamesLoading).toBe(false)
    expect(cloud.gamesLoaded).toBe(true)
  })

  it('a first read that fails is kept for «Riprova», a later one leaves the rows', async () => {
    cloud.gamesLoaded = false
    cloud.gamesError = null
    bridge.games.mockRejectedValue(offline)
    await expect(loadGames()).rejects.toEqual(offline)
    expect(cloud.gamesError).toEqual(offline)
    expect(cloud.gamesLoading).toBe(false)
    bridge.games.mockResolvedValue([])
    await loadGames()
    expect(cloud.gamesError).toBeNull()
    bridge.games.mockRejectedValue(offline)
    await expect(loadGames()).rejects.toEqual(offline)
    expect(cloud.gamesError).toBeNull()
    expect(cloud.gamesLoaded).toBe(true)
  })

  it('a row answered while a read runs ends the reading (the read is dropped)', async () => {
    let answer: (g: CloudGame[]) => void = () => {}
    bridge.games.mockReturnValue(new Promise(r => (answer = r)))
    const load = loadGames()
    applyGame(id('09'), {
      id: id('09'),
      title: 'B',
      console: 'nds',
      size: 1,
      state: 'both',
      here: true,
      onDrive: true,
      savesOnDrive: false,
      devices: [],
    })
    expect(cloud.gamesLoading).toBe(false)
    answer([])
    await load
    expect(cloud.games.map(g => g.id)).toContain(id('09'))
  })
})

describe('G04', () => {
  it('queues one question per game, the newer replacing the older', () => {
    askConflict(conflict('01', 'old'))
    askConflict(conflict('02'))
    askConflict(conflict('01', 'new'))
    expect(cloud.conflicts.map(c => c.title)).toEqual(['new', 'T'])
    dropConflict(id('01'))
    expect(cloud.conflicts.map(c => c.id)).toEqual([id('02')])
  })
})

describe('G05', () => {
  const g = { id: id('01'), title: 'Brina' }

  it('opens at once when not signed in, free or here', async () => {
    applyStatus(status({ signedIn: false }))
    expect(await clearToLaunch(g)).toBe(true)
    expect(bridge.launchCheck).not.toHaveBeenCalled()
    applyStatus(status())
    bridge.launchCheck.mockResolvedValue({ kind: 'here' })
    expect(await clearToLaunch(g)).toBe(true)
  })

  it('never keeps a game from opening because the check failed', async () => {
    bridge.launchCheck.mockRejectedValue(offline)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await clearToLaunch(g)).toBe(true)
    warn.mockRestore()
  })

  it('asks when another device has it open, and opens on «Gioca comunque»', async () => {
    bridge.launchCheck.mockResolvedValue({ kind: 'elsewhere', name: 'Phone', since: 5, beat: 9 })
    const asked = clearToLaunch(g)
    await flush()
    expect(cloud.inUse).toEqual({ ...g, kind: 'open', device: 'Phone', at: 5, opened: false })
    answerInUse('play')
    expect(await asked).toBe(true)
    expect(cloud.inUse).toBeNull()
    // Its own `cloud://in-use` is not asked again.
    expect(inUseToAsk(g.id)).toBe(false)
  })

  it('answers an older question «Annulla» when a newer one comes', async () => {
    const first = askInUse({ ...g, kind: 'open', device: 'A', at: 1, opened: false })
    const second = askInUse({ ...g, id: id('02'), kind: 'open', device: 'B', at: 1, opened: true })
    expect(await first).toBe('cancel')
    answerInUse('cancel')
    expect(await second).toBe('cancel')
    expect(inUseToAsk(id('02'))).toBe(true)
  })
})

describe('the wait for another device (#195)', () => {
  const g = { id: id('01'), title: 'Dual' }
  const closing = (done: number) => ({ kind: 'closing', name: 'Phone', done, total: 10, beat: 1 })

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits while the other device pushes, shows how far, and opens once its saves came', async () => {
    bridge.launchCheck
      .mockResolvedValueOnce(closing(2))
      .mockResolvedValueOnce(closing(6))
      .mockResolvedValueOnce({ kind: 'free' })
    const opened = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    expect(cloud.launchWait).toMatchObject({
      id: g.id,
      reason: 'closing',
      device: 'Phone',
      done: 2,
      total: 10,
    })
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(cloud.launchWait?.done).toBe(6)
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(await opened).toBe(true)
    expect(cloud.launchWait).toBeNull()
    expect(bridge.launchCheck).toHaveBeenCalledTimes(3)
    expect(bridge.skipNextPull).not.toHaveBeenCalled()
  })

  it('opens now without the pull on «Gioca senza aspettare», and nothing on «Annulla»', async () => {
    bridge.launchCheck.mockResolvedValue(closing(1))
    const skipped = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    answerWait('skip')
    expect(await skipped).toBe(true)
    expect(bridge.skipNextPull).toHaveBeenCalledWith(g.id)
    const cancelled = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    answerWait('cancel')
    expect(await cancelled).toBe(false)
    expect(cloud.launchWait).toBeNull()
  })

  it('waits after «Aspetta» for the other device to close, then for its push', async () => {
    bridge.launchCheck
      .mockResolvedValueOnce({ kind: 'elsewhere', name: 'Phone', since: 5, beat: 9 })
      .mockResolvedValueOnce({ kind: 'elsewhere', name: 'Phone', since: 5, beat: 9 })
      .mockResolvedValueOnce(closing(3))
      .mockResolvedValueOnce({ kind: 'free' })
    const opened = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    answerInUse('wait')
    await vi.advanceTimersByTimeAsync(0)
    expect(cloud.launchWait?.reason).toBe('open')
    expect(cloud.inUse).toBeNull()
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(cloud.launchWait?.reason).toBe('closing')
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(await opened).toBe(true)
  })

  it('asks about saves not uploaded there, and opens when the checks keep failing', async () => {
    bridge.launchCheck.mockResolvedValueOnce({ kind: 'notUploaded', name: 'Phone', closed: 7 })
    const asked = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    expect(cloud.inUse).toMatchObject({ kind: 'notUploaded', device: 'Phone', at: 7 })
    answerInUse('cancel')
    expect(await asked).toBe(false)

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    bridge.launchCheck.mockResolvedValueOnce(closing(1)).mockRejectedValue(offline)
    const opened = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(POLL_MS * 4)
    expect(await opened).toBe(true)
    warn.mockRestore()
  })

  it('drops an older wait once a newer open starts (rule 7)', async () => {
    bridge.launchCheck.mockResolvedValue(closing(1))
    const older = clearToLaunch(g)
    await vi.advanceTimersByTimeAsync(0)
    bridge.launchCheck.mockResolvedValue({ kind: 'free' })
    const newer = clearToLaunch({ id: id('02'), title: 'Other' })
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(await newer).toBe(true)
    expect(await older).toBe(false)
  })
})

describe('the bar of a push after the close (#195)', () => {
  const started = { id: id('01'), title: 'Dual', state: { kind: 'started' } } as const

  it('tells a failure on its bar, never again as a toast from the status', () => {
    applyPush(started)
    applyPush({ ...started, state: { kind: 'failed', error: offline } })
    applyStatus(status({ error: offline }))
    expect(bridge.report).not.toHaveBeenCalled()
    expect(cloud.pushBars.map(b => b.state)).toEqual(['failed'])
  })

  it('turns «Riprova» at once, and shows a refusal before the push as its failure', async () => {
    applyPush({ ...started, state: { kind: 'failed', error: offline } })
    bridge.gamePush.mockRejectedValueOnce({ code: 'cloudNotSignedIn' })
    const retried = retryPush(id('01'))
    expect(cloud.pushBars[0]).toMatchObject({ state: 'pushing', retrying: true })
    await retried
    expect(cloud.pushBars[0]).toMatchObject({
      state: 'failed',
      error: { code: 'cloudNotSignedIn' },
    })
    // Pushed this time: its events end it.
    bridge.gamePush.mockResolvedValueOnce(status())
    const again = retryPush(id('01'))
    applyPush(started)
    expect(cloud.pushBars[0]).toMatchObject({ state: 'pushing', retrying: true })
    applyPush({ ...started, state: { kind: 'done' } })
    await again
    expect(cloud.pushBars[0]).toMatchObject({ state: 'done', retrying: false })
  })

  it('a refusal with no bar (the notification centre’s «Riprova», #386) is told to the user', async () => {
    cloud.pushBars = []
    bridge.gamePush.mockRejectedValueOnce({ code: 'saveGameOpen' })
    await retryPush(id('01'))
    expect(bridge.report).toHaveBeenCalledWith({ code: 'saveGameOpen' })
  })
})
