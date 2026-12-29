// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Notice, Notification } from '@/emu'
import {
  NoticeTone,
  badgeText,
  filterCounts,
  filterNotices,
  isHistory,
  isToDo,
  noticeSections,
  noticeView,
  noticeWhen,
  offersUpdate,
  unreadCount,
} from './notifications'

const t = (key: string, p?: Record<string, unknown>, n?: number) =>
  `<${key}${n === undefined ? '' : `#${n}`}${p ? JSON.stringify(p) : ''}>`
// The module's own `t` type is vue-i18n's; the fake answers the same calls.
const i18n = { t } as unknown as Parameters<typeof noticeView>[1]

let next = 1
const note = (notice: Notice, over: Partial<Notification> = {}): Notification => ({
  id: next++,
  at: 0,
  read: false,
  notice,
  ...over,
})

const GAME = 'gba:1a2b'

describe('the sync’s history', () => {
  const moved = (uploaded: number, downloaded: number) =>
    note({ kind: 'savesSynced', game: GAME, title: 'Star Pilot', uploaded, downloaded })

  it('a game’s saves say their count and the way they went', () => {
    const view = (up: number, down: number) => noticeView(moved(up, down), i18n)
    expect(view(2, 0).text).toBe('<notifications.kind.savesSynced.uploaded#2{"n":2}>')
    expect(view(2, 0).icon).toBe('upload')
    expect(view(0, 1).text).toBe('<notifications.kind.savesSynced.downloaded#1{"n":1}>')
    expect(view(0, 1).icon).toBe('download')
    expect(view(1, 1).icon).toBe('sync')
    expect(view(2, 0).gameTitle).toBe('Star Pilot')
  })

  it('the settings and a failure with its reason', () => {
    const settings = noticeView(note({ kind: 'settingsSynced', uploaded: 1, downloaded: 0 }), i18n)
    expect(settings.text).toBe('<notifications.kind.settingsSynced.text#1{"n":1}>')
    const failed = noticeView(note({ kind: 'syncFailed', reason: 'driveFull' }), i18n)
    expect(failed.text).toBe('<notifications.kind.syncFailed.reason.driveFull>')
    expect(failed.icon).toBe('failed')
  })

  it('its lines are told apart from the notifications', () => {
    expect(isHistory(moved(1, 0))).toBe(true)
    expect(isHistory(note({ kind: 'syncFailed', reason: 'refused' }))).toBe(true)
    expect(isHistory(note({ kind: 'syncDone', uploaded: 1, downloaded: 0 }))).toBe(false)
  })
})

describe('noticeView', () => {
  it('saves not uploaded: the game, Drive’s silence, «Riprova»', () => {
    const v = noticeView(note({ kind: 'savesNotUploaded', game: GAME, title: 'Star Pilot' }), i18n)
    expect(v).toEqual({
      title: '<notifications.kind.savesNotUploaded.title>',
      game: GAME,
      gameTitle: 'Star Pilot',
      text: '<notifications.kind.savesNotUploaded.text>',
      icon: 'cloudOff',
      tone: NoticeTone.Warning,
      action: 'retryPush',
    })
  })

  it('two versions of the saves: «Scegli»', () => {
    const v = noticeView(note({ kind: 'savesConflict', game: GAME, title: 'Star Pilot' }), i18n)
    expect(v.action).toBe('chooseConflict')
    expect(v.gameTitle).toBe('Star Pilot')
    expect(v.tone).toBe(NoticeTone.Warning)
  })

  it('played on another device: its name and the minutes, no action', () => {
    const v = noticeView(
      note({
        kind: 'playedElsewhere',
        game: GAME,
        title: 'Star Pilot',
        device: 'Pixel 8',
        minutes: 40,
      }),
      i18n,
    )
    expect(v.title).toBe('<notifications.kind.playedElsewhere.title{"device":"Pixel 8"}>')
    expect(v.text).toBe('<notifications.kind.playedElsewhere.text#40{"n":40}>')
    expect(v.action).toBeNull()
  })

  it('games found: how many, «Mostra» the library', () => {
    const v = noticeView(note({ kind: 'gamesFound', count: 3 }), i18n)
    expect(v.title).toBe('<notifications.kind.gamesFound.title#3{"n":3}>')
    expect(v.game).toBeNull()
    expect(v.action).toBe('showLibrary')
  })

  it('sync done: one plural per side, both counts when both moved, no action', () => {
    const view = (uploaded: number, downloaded: number) =>
      noticeView(note({ kind: 'syncDone', uploaded, downloaded }), i18n)
    expect(view(3, 0).text).toBe('<notifications.kind.syncDone.uploaded#3{"n":3}>')
    expect(view(0, 1).text).toBe('<notifications.kind.syncDone.downloaded#1{"n":1}>')
    const both = view(2, 5)
    expect(both.text).toBe('<notifications.kind.syncDone.both{"uploaded":2,"downloaded":5}>')
    expect(both.icon).toBe('sync')
    expect(both.action).toBeNull()
  })

  it('an update ready: its version, «Aggiorna», in the accent', () => {
    const v = noticeView(note({ kind: 'updateReady', version: '0.0.33' }), i18n)
    expect(v.title).toBe('<notifications.kind.updateReady.title{"version":"0.0.33"}>')
    expect(v.action).toBe('update')
    expect(v.tone).toBe(NoticeTone.Accent)
  })

  it('the notes of a new version: «Leggi»', () => {
    expect(noticeView(note({ kind: 'news', version: '0.0.33' }), i18n).action).toBe('readNews')
  })

  it('a part not working: audio and video lead to their settings, the others to nothing', () => {
    const part = (p: 'audio' | 'video' | 'controllers' | 'data') =>
      noticeView(note({ kind: 'problem', part: p }), i18n)
    expect(part('audio').action).toBe('audioSettings')
    expect(part('video').action).toBe('videoSettings')
    expect(part('controllers').action).toBeNull()
    expect(part('data').action).toBeNull()
    expect(part('audio').title).toBe('<notifications.kind.problem.audio.title>')
    expect(part('audio').tone).toBe(NoticeTone.Danger)
  })

  it('no audio on a phone: no output to choose, its words and button say the audio settings', () => {
    const audio = (device: 'desktop' | 'phone') =>
      noticeView(note({ kind: 'problem', part: 'audio' }), i18n, device)
    expect(audio('desktop').action).toBe('audioSettings')
    expect(audio('desktop').text).toBe('<notifications.kind.problem.audio.text>')
    expect(audio('phone').action).toBe('audioLatency')
    expect(audio('phone').text).toBe('<notifications.kind.problem.audio.textPhone>')
    expect(audio('phone').title).toBe('<notifications.kind.problem.audio.title>')
    // The video notice is the same on both.
    const video = noticeView(note({ kind: 'problem', part: 'video' }), i18n, 'phone')
    expect(video.action).toBe('videoSettings')
  })

  it('a controller connected, kept from an older build, still reads', () => {
    const v = noticeView(note({ kind: 'controllerConnected', name: '' }), i18n)
    expect(v.text).toBe('<toast.gamepadUnnamed>')
    expect(v.action).toBeNull()
  })
})

describe('sections and filters', () => {
  // Days in UTC here: the test does not depend on the machine's zone.
  const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const DAY = 86_400_000
  const now = Date.UTC(2026, 11, 9, 12)

  const todo = note({ kind: 'savesNotUploaded', game: GAME, title: 'A' }, { at: now - 3 * DAY })
  const update = note({ kind: 'updateReady', version: '1' }, { at: now - 60_000, read: true })
  const today = note({ kind: 'gamesFound', count: 2 }, { at: now - 3_600_000 })
  const yesterday = note({ kind: 'news', version: '1' }, { at: now - DAY, read: true })
  const earlier = note({ kind: 'problem', part: 'controllers' }, { at: now - 5 * DAY, read: true })
  const list = [update, today, yesterday, todo, earlier]

  it('what is to do: open matters and an update, however old', () => {
    expect(list.filter(isToDo)).toEqual([update, todo, earlier])
  })

  it('today, then earlier, whatever is to do; the list order kept, empty groups left out', () => {
    expect(noticeSections(list, now, dayOf)).toEqual([
      { key: 'today', items: [update, today] },
      { key: 'earlier', items: [yesterday, todo, earlier] },
    ])
    expect(noticeSections([today], now, dayOf)).toEqual([{ key: 'today', items: [today] }])
    expect(noticeSections([], now, dayOf)).toEqual([])
  })

  it('a notice just after midnight is today, one just before is earlier', () => {
    const midnight = Date.UTC(2026, 11, 9)
    const after = note({ kind: 'gamesFound', count: 1 }, { at: midnight + 1 })
    const before = note({ kind: 'gamesFound', count: 1 }, { at: midnight - 1 })
    expect(noticeSections([after, before], now, dayOf).map(s => s.key)).toEqual([
      'today',
      'earlier',
    ])
  })

  it('filters: every one, what is to do, what is unread; with their counts', () => {
    expect(filterNotices(list, 'all')).toEqual(list)
    expect(filterNotices(list, 'todo')).toEqual([update, todo, earlier])
    expect(filterNotices(list, 'unread')).toEqual([today, todo])
    expect(filterCounts(list)).toEqual({ all: 5, todo: 3, unread: 2 })
  })
})

describe('the bell', () => {
  it('counts the unread ones; the badge says 99+ past 99 and nothing at 0', () => {
    expect(
      unreadCount([
        note({ kind: 'gamesFound', count: 1 }),
        note({ kind: 'gamesFound', count: 1 }, { read: true }),
      ]),
    ).toBe(1)
    expect(badgeText(0)).toBe('')
    expect(badgeText(7)).toBe('7')
    expect(badgeText(100)).toBe('99+')
  })

  it('under an hour: minutes ago; else the day and time', () => {
    const labels = { ago: () => 'ago', time: () => 'time' }
    expect(noticeWhen(0, 3_599_999, labels)).toBe('ago')
    expect(noticeWhen(0, 3_600_000, labels)).toBe('time')
  })

  it('the update notice offers «Aggiorna» only while its version is the one offered', () => {
    const n = note({ kind: 'updateReady', version: '0.0.33' })
    expect(offersUpdate(n, '0.0.33')).toBe(true)
    expect(offersUpdate(n, '0.0.34')).toBe(false)
    expect(offersUpdate(n, null)).toBe(false)
  })
})
