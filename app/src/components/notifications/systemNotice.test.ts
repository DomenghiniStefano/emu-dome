// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Notification } from '@/emu'
import { systemNotice } from './systemNotice'
import type { NoticeView } from './notifications'

const view = (over: Partial<NoticeView> = {}): NoticeView => ({
  title: 'Two versions',
  game: 'nds:02',
  gameTitle: 'Dual Screen Tales',
  text: 'Choose which to keep',
  icon: 'versions',
  tone: 'warning',
  action: 'chooseConflict',
  ...over,
})
const note = (kind: Notification['notice']['kind'], read = false): Notification =>
  ({ id: 5, at: 0, read, notice: { kind } }) as Notification
const label = (a: string) => `<${a}>`

describe('a notice as a system notification', () => {
  it('carries its words, its game and its action', () => {
    expect(systemNotice(note('savesConflict'), view(), 'chooseConflict', label)).toEqual({
      id: 5,
      title: 'Two versions',
      text: 'Choose which to keep',
      game: 'Dual Screen Tales',
      action: 'chooseConflict',
      actionLabel: '<chooseConflict>',
    })
  })

  it('without an action, only its words', () => {
    expect(
      systemNotice(note('playedElsewhere'), view({ action: null }), null, label),
    ).toMatchObject({ action: null, actionLabel: null })
  })

  it('none for saves not uploaded (its own notification, #195) or one already read', () => {
    expect(systemNotice(note('savesNotUploaded'), view(), 'retryPush', label)).toBeNull()
    expect(systemNotice(note('savesConflict', true), view(), 'chooseConflict', label)).toBeNull()
  })
})
