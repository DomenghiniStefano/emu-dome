import { describe, expect, it } from 'vitest'
import type { Notice, Notification } from '@/emu'
import { cloudActivity } from './cloudActivity'

let next = 1
const note = (notice: Notice, at: number): Notification => ({ id: next++, at, read: false, notice })

describe('cloudActivity', () => {
  it('keeps the sync’s notices only, newest first', () => {
    const done = note({ kind: 'syncDone', uploaded: 2, downloaded: 0 }, 10)
    const conflict = note({ kind: 'savesConflict', game: 'gba:1', title: 'Star Pilot' }, 30)
    const failed = note({ kind: 'savesNotUploaded', game: 'gba:1', title: 'Star Pilot' }, 20)
    const news = note({ kind: 'news', version: '0.0.9' }, 40)
    const pad = note({ kind: 'controllerConnected', name: 'Pad' }, 50)
    expect(cloudActivity([done, news, conflict, pad, failed])).toEqual([conflict, failed, done])
  })

  it('an empty list stays empty', () => {
    expect(cloudActivity([])).toEqual([])
  })
})
