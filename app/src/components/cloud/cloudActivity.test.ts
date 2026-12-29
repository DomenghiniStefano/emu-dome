// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Notice, Notification } from '@/emu'
import type { NoticeView } from '@/components/notifications/notifications'
import { activityText, cloudActivity } from './cloudActivity'

let next = 1
const note = (notice: Notice, at: number): Notification => ({ id: next++, at, read: false, notice })

const t = (key: string, p?: Record<string, unknown>, n?: number) =>
  `<${key}${n === undefined ? '' : `#${n}`}${p ? JSON.stringify(p) : ''}>`
const i18n = { t } as unknown as Parameters<typeof activityText>[2]
const view = (over: Partial<NoticeView>) =>
  ({ title: 'T', text: 'X', gameTitle: null, ...over }) as NoticeView

describe('cloudActivity', () => {
  it('keeps the sync’s lines and notices only, newest first', () => {
    const moved = note(
      { kind: 'savesSynced', game: 'gba:1', title: 'Star Pilot', uploaded: 2, downloaded: 0 },
      10,
    )
    const settings = note({ kind: 'settingsSynced', uploaded: 1, downloaded: 0 }, 15)
    const failed = note({ kind: 'savesNotUploaded', game: 'gba:1', title: 'Star Pilot' }, 20)
    const conflict = note({ kind: 'savesConflict', game: 'gba:1', title: 'Star Pilot' }, 30)
    const down = note({ kind: 'syncFailed', reason: 'unreachable' }, 35)
    const done = note({ kind: 'syncDone', uploaded: 2, downloaded: 0 }, 36)
    const news = note({ kind: 'news', version: '0.0.9' }, 40)
    const pad = note({ kind: 'controllerConnected', name: 'Pad' }, 50)
    expect(cloudActivity([moved, done, news, conflict, pad, failed, down, settings])).toEqual([
      down,
      conflict,
      failed,
      settings,
      moved,
    ])
  })

  it('an empty list stays empty', () => {
    expect(cloudActivity([])).toEqual([])
  })
})

describe('activityText', () => {
  const saves = (uploaded: number, downloaded: number) =>
    note({ kind: 'savesSynced', game: 'gba:1', title: 'Star Pilot', uploaded, downloaded }, 0)

  it('a game’s saves: the game over the files on the phone, one sentence wide', () => {
    expect(activityText(saves(2, 0), view({ text: 'two' }), i18n, false)).toEqual({
      title: 'Star Pilot',
      sub: 'two',
    })
    const wide = (up: number, down: number) =>
      activityText(saves(up, down), view({ text: 'two' }), i18n, true)
    expect(wide(2, 0)).toEqual({
      title:
        '<cloud.activity.about{"title":"Star Pilot","what":"<notifications.kind.savesSynced.uploadedDrive#2{\\"n\\":2}>"}>',
    })
    expect(wide(0, 1).title).toContain('savesSynced.downloadedDrive#1')
    expect(wide(1, 1).title).toContain('"what":"two"')
  })

  it('the settings: their name, the files beside or under it', () => {
    const n = note({ kind: 'settingsSynced', uploaded: 1, downloaded: 0 }, 0)
    const v = view({ title: 'Settings', text: 'one' })
    expect(activityText(n, v, i18n, false)).toEqual({ title: 'Settings', sub: 'one' })
    expect(activityText(n, v, i18n, true)).toEqual({
      title: '<cloud.activity.about{"title":"Settings","what":"one"}>',
    })
  })

  it('a failed sync keeps its reason under its title, wide too', () => {
    const n = note({ kind: 'syncFailed', reason: 'unreachable' }, 0)
    const v = view({ title: 'Sync failed', text: 'Drive' })
    expect(activityText(n, v, i18n, true)).toEqual({ title: 'Sync failed', sub: 'Drive' })
  })
})
