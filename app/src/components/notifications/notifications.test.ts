import { describe, expect, it } from 'vitest'
import type { Notification } from '@/emu'
import {
  NoticeTone,
  badgeText,
  groupNotices,
  noticeJump,
  noticeView,
  noticeWhen,
  offersUpdate,
  unreadCount,
} from './notifications'

const t = (key: string) => `<${key}>`
const pad = (id: number, read: boolean, name = 'Xbox Wireless Controller'): Notification => ({
  id,
  at: 0,
  read,
  notice: { kind: 'controllerConnected', name },
})

describe('notifications', () => {
  it('a controller connected names it, or says «controller» when it has no name', () => {
    expect(noticeView(pad(1, false), { t })).toEqual({
      title: '<notifications.controllerConnected>',
      sub: 'Xbox Wireless Controller',
      tone: NoticeTone.Faint,
    })
    expect(noticeView(pad(1, false, ''), { t }).sub).toBe('<toast.gamepadUnnamed>')
  })

  it('an update ready names its version, in the accent', () => {
    const tv = (key: string, p?: Record<string, unknown>) => `<${key}${p ? JSON.stringify(p) : ''}>`
    const n: Notification = {
      id: 2,
      at: 0,
      read: false,
      notice: { kind: 'updateReady', version: '0.0.2' },
    }
    expect(noticeView(n, { t: tv })).toEqual({
      title: '<notifications.updateReady{"version":"0.0.2"}>',
      sub: '<notifications.updateReadySub>',
      tone: NoticeTone.Accent,
    })
  })

  it('the notes of a new version name it and lead to the «Novità» page; the others lead nowhere', () => {
    const tv = (key: string, p?: Record<string, unknown>) => `<${key}${p ? JSON.stringify(p) : ''}>`
    const n: Notification = {
      id: 3,
      at: 0,
      read: false,
      notice: { kind: 'news', version: '0.0.15' },
    }
    expect(noticeView(n, { t: tv })).toEqual({
      title: '<notifications.news{"version":"0.0.15"}>',
      sub: '<notifications.newsSub>',
      tone: NoticeTone.Faint,
    })
    expect(noticeJump(n)).toBe('news')
    expect(noticeJump(pad(1, false))).toBeNull()
  })

  it('a new version’s notice offers the update only while that version is the one offered (#212)', () => {
    const ready = (version: string): Notification => ({
      id: 4,
      at: 0,
      read: false,
      notice: { kind: 'updateReady', version },
    })
    expect(offersUpdate(ready('0.0.16'), '0.0.16')).toBe(true)
    // An older notice, a newer version offered since, or none offered (installed, put off).
    expect(offersUpdate(ready('0.0.15'), '0.0.16')).toBe(false)
    expect(offersUpdate(ready('0.0.16'), null)).toBe(false)
    // Another kind never does.
    expect(offersUpdate(pad(1, false), '0.0.16')).toBe(false)
  })

  it('counts the unread ones, and the badge stops at 99+', () => {
    expect(unreadCount([pad(1, false), pad(2, true), pad(3, false)])).toBe(2)
    expect(badgeText(0)).toBe('')
    expect(badgeText(7)).toBe('7')
    expect(badgeText(100)).toBe('99+')
  })

  it('says minutes ago under an hour, else the day and time', () => {
    const labels = { ago: () => 'ago', time: () => 'time' }
    const now = 10_000_000
    expect(noticeWhen(now - 59 * 60_000, now, labels)).toBe('ago')
    expect(noticeWhen(now - 61 * 60_000, now, labels)).toBe('time')
  })
  it('consecutive notices of one kind and values are one row: newest shown, every id kept (#229)', () => {
    const g = groupNotices([
      pad(5, true),
      pad(4, false),
      pad(3, false),
      pad(2, false, 'Other'),
      pad(1, true),
    ])
    expect(g.map(x => x.ids)).toEqual([[5, 4, 3], [2], [1]])
    expect(g[0]?.n.id).toBe(5)
    expect(g[0]?.unreadIds).toEqual([4, 3])
    expect(g[0]?.read).toBe(false)
    expect(g[2]?.read).toBe(true)
  })

  it('the same notice apart (another between) stays two rows, and an empty list none', () => {
    const news: Notification = {
      id: 2,
      at: 0,
      read: true,
      notice: { kind: 'news', version: '1.0.0' },
    }
    expect(groupNotices([pad(3, false), news, pad(1, false)])).toHaveLength(3)
    expect(groupNotices([])).toEqual([])
  })
})
