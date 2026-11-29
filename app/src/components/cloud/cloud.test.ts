// The Cloud section's pure decisions: the status line, the space bar, a game's action and tone,
// the Drive-only games, G05's minutes, a transfer's share and which X stops it.
import { describe, expect, it } from 'vitest'
import type { CloudGame, CloudProgress, CloudStatus, GameId } from '@/emu'
import {
  cancelTarget,
  coverOf,
  driveOnly,
  errorKey,
  gameAction,
  gameTone,
  minutesSince,
  progressOf,
  spaceBar,
  statusLine,
  syncSign,
  transferKey,
  transferShare,
  type TransferLine,
} from './cloud'

const GB = 1024 ** 3
const status = (over: Partial<CloudStatus> = {}): CloudStatus => ({
  configured: true,
  supported: true,
  signedIn: true,
  account: null,
  quota: null,
  emudomeBytes: null,
  syncing: false,
  lastSync: 1,
  conflicts: [],
  pending: [],
  error: null,
  folder: null,
  chooseFolder: false,
  opensLinks: true,
  ...over,
})
const id = (hex: string) => `gba:${hex}` as GameId
const game = (over: Partial<CloudGame>): CloudGame => ({
  id: id('aa'),
  title: 'A',
  console: 'gba',
  size: 1,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: true,
  devices: [],
  ...over,
})

const progress = (over: Partial<CloudProgress>): CloudProgress => ({
  phase: 'uploading',
  game: id('aa'),
  title: 'Pocket Quest',
  cancellable: true,
  done: 0,
  total: 0,
  ...over,
})

describe('statusLine', () => {
  it('puts a transfer first, then a run, a failure, the conflicts, the pending games', () => {
    const offline = { code: 'cloudOffline' } as const
    const busy = status({ syncing: true, error: offline })
    expect(statusLine(busy, progress({ done: 45, total: 100 }))).toEqual({
      kind: 'transfer',
      phase: 'uploading',
      game: id('aa'),
      title: 'Pocket Quest',
      share: 45,
      cancellable: true,
    })
    expect(statusLine(busy, null)).toEqual({ kind: 'busy' })
    expect(statusLine(busy, progress({ phase: 'done' }))).toEqual({ kind: 'busy' })
    expect(statusLine(status({ error: offline, conflicts: [id('a')] }), null)).toEqual({
      kind: 'error',
      error: offline,
    })
    const both = status({ conflicts: [id('a'), id('b')], pending: [id('c')] })
    expect(statusLine(both, null)).toEqual({ kind: 'conflicts', n: 2 })
    expect(statusLine(status({ pending: [id('c')] }), null)).toEqual({ kind: 'pending', n: 1 })
  })

  it('says synced, or never synced before the first sync', () => {
    expect(statusLine(status(), null)).toEqual({ kind: 'synced' })
    expect(statusLine(status({ lastSync: null }), null)).toEqual({ kind: 'never' })
  })

  it('has no share, so no bar, while the size is unknown', () => {
    const line = statusLine(status({ syncing: true }), progress({ phase: 'pushing' }))
    expect(line).toMatchObject({ kind: 'transfer', share: null })
  })
})

describe('a transfer’s words and its X', () => {
  const line = (over: Partial<TransferLine>): TransferLine => ({
    kind: 'transfer',
    phase: 'uploading',
    game: id('aa'),
    title: 'A',
    share: null,
    cancellable: true,
    ...over,
  })

  it('names what moves', () => {
    expect(transferKey(line({}))).toBe('cloud.transfer.uploading')
    expect(transferKey(line({ phase: 'pulling' }))).toBe('cloud.transfer.pulling')
    expect(transferKey(line({ phase: 'syncing' }))).toBe('cloud.transfer.syncingGame')
    expect(transferKey(line({ phase: 'syncing', game: null }))).toBe('cloud.transfer.syncing')
  })

  it('stops a whole sync, or one game file', () => {
    expect(cancelTarget(line({ phase: 'syncing' }))).toBeNull()
    expect(cancelTarget(line({ phase: 'downloading' }))).toBe(id('aa'))
  })
})

describe('spaceBar', () => {
  it('is null until Drive measured the space', () => {
    expect(spaceBar(status())).toBeNull()
  })

  it('splits the space into EmuDome, the other files and what is free', () => {
    const bar = spaceBar(
      status({ quota: { limit: 15 * GB, usage: 6 * GB }, emudomeBytes: 1.5 * GB }),
    )
    expect(bar).toEqual({
      emudome: 0.1,
      other: 0.3,
      emudomeBytes: 1.5 * GB,
      otherBytes: 4.5 * GB,
      free: 9 * GB,
      limit: 15 * GB,
    })
  })

  it('has no shares and no free space without a limit', () => {
    const bar = spaceBar(status({ quota: { limit: null, usage: 2 * GB }, emudomeBytes: GB }))
    expect(bar).toMatchObject({ emudome: 0, other: 0, free: null, limit: null, otherBytes: GB })
  })

  it('never runs past the bar, whatever Drive counted', () => {
    const bar = spaceBar(status({ quota: { limit: GB, usage: 3 * GB }, emudomeBytes: 5 * GB }))
    expect(bar).toMatchObject({ emudome: 1, other: 0, free: 0, emudomeBytes: 3 * GB })
    const none = spaceBar(status({ quota: { limit: GB, usage: GB / 2 }, emudomeBytes: null }))
    expect(none).toMatchObject({ emudome: 0, other: 0.5, emudomeBytes: 0 })
  })
})

describe('gameAction and gameTone', () => {
  it('uploads a game only here, downloads one only on Drive, removes one on Drive', () => {
    expect(gameAction(game({ state: 'localOnly', onDrive: false }))).toBe('upload')
    expect(gameAction(game({ state: 'driveOnly', here: false }))).toBe('download')
    expect(gameAction(game({ state: 'both' }))).toBe('remove')
    expect(gameAction(game({ state: 'conflict' }))).toBe('remove')
    expect(gameAction(game({ state: 'conflict', onDrive: false }))).toBeNull()
  })

  it('marks both places good and two versions to look at', () => {
    expect(gameTone('both')).toBe('ok')
    expect(gameTone('conflict')).toBe('warn')
    expect(gameTone('driveOnly')).toBe('quiet')
    expect(gameTone('localOnly')).toBe('quiet')
  })
})

describe('driveOnly', () => {
  it('keeps the games only on Drive and not in this library', () => {
    const only = game({ id: id('01'), state: 'driveOnly', here: false })
    const games = [only, game({ id: id('02') }), game({ id: id('03'), state: 'localOnly' })]
    expect(driveOnly(games)).toEqual([only])
  })
})

describe('minutesSince', () => {
  it('counts whole minutes, at least one', () => {
    expect(minutesSince(0, 12 * 60_000 + 20_000)).toBe(12)
    expect(minutesSince(1000, 1000)).toBe(1)
    // Another device's clock ahead of this one.
    expect(minutesSince(5000, 1000)).toBe(1)
  })
})

describe('transfers', () => {
  const p = (over: Partial<CloudProgress>): CloudProgress => ({
    phase: 'pulling',
    game: id('aa'),
    title: null,
    cancellable: false,
    done: 0,
    total: 0,
    ...over,
  })

  it('has no share while the size is unknown', () => {
    expect(transferShare(null)).toBeNull()
    expect(transferShare(p({}))).toBeNull()
    expect(transferShare(p({ done: 25, total: 100 }))).toBe(25)
    expect(transferShare(p({ done: 150, total: 100 }))).toBe(100)
  })

  it('the top bar’s sign: saves going up, a sync, a push just done; nothing else', () => {
    expect(syncSign(p({ phase: 'pushing' }), null)).toBe('pushing')
    expect(syncSign(p({ phase: 'syncing', game: null }), null)).toBe('syncing')
    expect(syncSign(null, id('aa'))).toBe('pushed')
    expect(syncSign(p({ phase: 'pushing' }), id('aa'))).toBe('pushing')
    // A pull (G03), a game file (its row's bar) and nothing at all show no sign.
    expect(syncSign(p({ phase: 'pulling' }), null)).toBeNull()
    expect(syncSign(p({ phase: 'uploading' }), null)).toBeNull()
    expect(syncSign(p({ phase: 'downloading' }), null)).toBeNull()
    expect(syncSign(null, null)).toBeNull()
  })

  it('finds the transfer of a phase and a game', () => {
    const pull = p({})
    expect(progressOf(pull, 'pulling', id('aa'))).toBe(pull)
    expect(progressOf(pull, 'pulling', null)).toBe(pull)
    expect(progressOf(pull, 'pulling', id('bb'))).toBeNull()
    expect(progressOf(pull, 'pushing', null)).toBeNull()
    expect(progressOf(null, 'pulling', null)).toBeNull()
  })
})

describe('coverOf', () => {
  it('uses the library’s cover, else the title on the neutral surface', () => {
    const own = {
      console: 'gba',
      title: 'Mine',
      colour: '#123456',
      cover: 'user',
      coverUrl: 'emu://cover/x',
    } as const
    expect(coverOf(game({}), own)).toBe(own)
    expect(coverOf(game({ title: 'Drive' }), undefined)).toEqual({
      console: 'gba',
      title: 'Drive',
      colour: 'var(--surface-raised)',
      cover: 'generated',
      coverUrl: null,
    })
  })
})

describe('errorKey', () => {
  it('is the code, or null', () => {
    expect(errorKey(null)).toBeNull()
    expect(errorKey({ code: 'cloudAccessExpired' })).toBe('cloudAccessExpired')
  })
})
