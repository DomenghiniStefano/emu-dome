// The Cloud section's pure decisions: the status line, the space bar,
// G05's minutes, a transfer's share and which X stops it.
import { describe, expect, it } from 'vitest'
import type { CloudGame, CloudProgress, CloudStatus, GameId } from '@/emu'
import {
  accountLine,
  bannerError,
  cancelTarget,
  coverOf,
  focusOnTabs,
  errorKey,
  lastRowOf,
  minutesSince,
  panelUnderTab,
  progressOf,
  spaceBar,
  statusLine,
  cloudStateOf,
  cloudToSay,
  transferKey,
  transferShare,
  type TransferLine,
} from './cloud'
import { CloudState } from '@/design-system/components/cloud-status'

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
  syncedGames: 0,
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
  step: null,
  steps: null,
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
      step: null,
      steps: null,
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

  it('says synced with when and how many games, or never synced before the first sync', () => {
    expect(statusLine(status({ lastSync: 7, syncedGames: 12 }), null)).toEqual({
      kind: 'synced',
      at: 7,
      games: 12,
    })
    expect(statusLine(status({ lastSync: null }), null)).toEqual({ kind: 'never' })
  })

  it('says which game of how many a sync is on', () => {
    const line = statusLine(
      status({ syncing: true }),
      progress({ phase: 'syncing', step: 2, steps: 3, cancellable: true }),
    )
    expect(line).toMatchObject({ kind: 'transfer', step: 2, steps: 3 })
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
    step: null,
    steps: null,
    ...over,
  })

  it('names what moves', () => {
    expect(transferKey(line({}))).toBe('cloud.transfer.uploading')
    expect(transferKey(line({ phase: 'pulling', share: 0 }))).toBe('cloud.transfer.pulling')
    expect(transferKey(line({ phase: 'syncing' }))).toBe('cloud.transfer.syncingGame')
    expect(transferKey(line({ phase: 'syncing', game: null }))).toBe('cloud.transfer.syncing')
  })

  it('says a pull is checking Drive until it knows of something to download (#197)', () => {
    expect(transferKey(line({ phase: 'pulling' }))).toBe('cloud.transfer.checking')
    expect(transferKey(line({ phase: 'pulling', share: 0 }))).toBe('cloud.transfer.pulling')
    expect(transferKey(line({ phase: 'pushing' }))).toBe('cloud.transfer.pushing')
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
    step: null,
    steps: null,
    ...over,
  })

  it('has no share while the size is unknown', () => {
    expect(transferShare(null)).toBeNull()
    expect(transferShare(p({}))).toBeNull()
    expect(transferShare(p({ done: 25, total: 100 }))).toBe(25)
    expect(transferShare(p({ done: 150, total: 100 }))).toBe(100)
  })

  it('the Cloud’s state in the shell: none unconnected, then sync, offline, attention, ok', () => {
    expect(cloudStateOf(null, null)).toBeNull()
    expect(cloudStateOf(status({ signedIn: false }), p({ phase: 'pushing' }))).toBeNull()
    expect(cloudStateOf(status(), null)).toBe(CloudState.Ok)
    // Anything moving, a transfer or a sync with none of its own, before any failure.
    const offline = { code: 'cloudOffline' } as const
    expect(cloudStateOf(status({ error: offline }), p({ phase: 'pushing' }))).toBe(CloudState.Sync)
    expect(cloudStateOf(status({ syncing: true }), null)).toBe(CloudState.Sync)
    // A transfer just done is no longer one.
    expect(cloudStateOf(status(), p({ phase: 'done' }))).toBe(CloudState.Ok)
    expect(cloudStateOf(status({ error: offline }), null)).toBe(CloudState.Offline)
    const expired = { code: 'cloudAccessExpired' } as const
    expect(cloudStateOf(status({ error: expired }), null)).toBe(CloudState.Attention)
    expect(cloudStateOf(status({ conflicts: [id('a')] }), null)).toBe(CloudState.Attention)
    expect(cloudStateOf(status({ chooseFolder: true }), null)).toBe(CloudState.Attention)
    // Games not on Drive yet go up at the next sync: nothing to do.
    expect(cloudStateOf(status({ pending: [id('a')] }), null)).toBe(CloudState.Ok)
  })

  it('a screen reader hears a sync start and how it ended, nothing else', () => {
    expect(cloudToSay(CloudState.Ok, CloudState.Sync)).toBe(CloudState.Sync)
    expect(cloudToSay(CloudState.Sync, CloudState.Ok)).toBe(CloudState.Ok)
    expect(cloudToSay(CloudState.Sync, CloudState.Offline)).toBe(CloudState.Offline)
    expect(cloudToSay(CloudState.Sync, CloudState.Sync)).toBeNull()
    expect(cloudToSay(CloudState.Ok, CloudState.Attention)).toBeNull()
    expect(cloudToSay(CloudState.Sync, null)).toBeNull()
    expect(cloudToSay(null, CloudState.Ok)).toBeNull()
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

describe('bannerError', () => {
  it('names the three failures the status card writes out', () => {
    expect(bannerError({ code: 'cloudOffline' })).toBe('offline')
    expect(bannerError({ code: 'cloudAccessExpired' })).toBe('expired')
    expect(bannerError({ code: 'cloudQuotaFull', params: { needed: 2, available: 1 } })).toBe(
      'full',
    )
  })
  it('is null for any other, which keeps its own text', () => {
    expect(bannerError({ code: 'cloudRequestFailed' })).toBeNull()
  })
})

describe('focusOnTabs', () => {
  const page = () => {
    const root = document.createElement('div')
    root.innerHTML =
      '<button id="sync"></button><div role="tablist"><button role="tab" id="t"></button></div>' +
      '<div role="tabpanel"><button id="row"></button></div>'
    document.body.append(root)
    return root
  }
  it('follows from a tab or from inside the panel', () => {
    const root = page()
    expect(focusOnTabs(root, root.querySelector('#t'))).toBe(true)
    expect(focusOnTabs(root, root.querySelector('#row'))).toBe(true)
    root.remove()
  })
  it('stays on the status card, on <body> and outside the section', () => {
    const root = page()
    expect(focusOnTabs(root, root.querySelector('#sync'))).toBe(false)
    expect(focusOnTabs(root, document.body)).toBe(false)
    expect(focusOnTabs(null, root.querySelector('#t'))).toBe(false)
    root.remove()
  })
})

describe('lastRowOf', () => {
  it('is true only on a control with no usable control of the block under it', () => {
    const block = document.createElement('div')
    block.innerHTML =
      '<button id="a"></button><button id="b"></button><button id="c" aria-disabled="true"></button>'
    document.body.append(block)
    const at = (id: string, top: number) => {
      const el = block.querySelector<HTMLElement>(`#${id}`)
      if (!el) throw new Error(id)
      el.getBoundingClientRect = () => new DOMRect(0, top, 10, 10)
      return el
    }
    const [a, b] = [at('a', 0), at('b', 20)]
    at('c', 40)
    expect(lastRowOf(block, a)).toBe(false)
    // «c» is below «b» but unavailable: the controller skips it, so «b» is the last row.
    expect(lastRowOf(block, b)).toBe(true)
    expect(lastRowOf(null, a)).toBe(false)
    expect(lastRowOf(block, document.body)).toBe(false)
    block.remove()
  })
})

describe('panelUnderTab', () => {
  it('gives the shown panel only while the focus is on a tab of the section', () => {
    const root = document.createElement('div')
    root.innerHTML =
      '<div role="tablist"><button id="t" role="tab"></button></div>' +
      '<div role="tabpanel" hidden id="p1"></div><div role="tabpanel" id="p2"><button id="b"></button></div>'
    document.body.append(root)
    expect(panelUnderTab(root, root.querySelector('#t'))?.id).toBe('p2')
    expect(panelUnderTab(root, root.querySelector('#b'))).toBeNull()
    expect(panelUnderTab(root, document.body)).toBeNull()
    expect(panelUnderTab(null, root.querySelector('#t'))).toBeNull()
    root.remove()
  })
})

describe('accountLine', () => {
  it('names the account by name and email, the one known, or nothing', () => {
    expect(accountLine({ name: 'Ada', email: 'ada@x.org' }, false)).toBe('Ada · ada@x.org')
    expect(accountLine({ name: null, email: 'ada@x.org' }, false)).toBe('ada@x.org')
    expect(accountLine({ name: 'ada@x.org', email: 'ada@x.org' }, false)).toBe('ada@x.org')
    expect(accountLine({ name: null, email: null }, false)).toBeNull()
    expect(accountLine(null, false)).toBeNull()
  })
  it('shows nothing in streamer mode', () => {
    expect(accountLine({ name: 'Ada', email: 'ada@x.org' }, true)).toBeNull()
  })
})
