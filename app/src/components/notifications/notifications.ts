// X03, the notification centre's words and looks, pure: what a notification says (its code and
// values from Rust, `Notice`, turned into text here), the colour of its dot, when it happened,
// and the bell's count.
import type { Notification } from '@/emu'
import type { Translator } from '@/i18n/message'

/** The colour of a notification's dot, by what it is about (mockup «Ricerca e notifiche»). */
export const NoticeTone = {
  /** Something done (a sync). */
  Success: 'success',
  /** Something to look at (a cover not found). */
  Warning: 'warning',
  /** Something offered (an update ready). */
  Accent: 'accent',
  /** A fact (a controller connected). */
  Faint: 'faint',
} as const
export type NoticeTone = (typeof NoticeTone)[keyof typeof NoticeTone]

/** One notification in words. */
export interface NoticeView {
  title: string
  sub: string
  tone: NoticeTone
}

export function noticeView(n: Notification, { t }: Pick<Translator, 't'>): NoticeView {
  switch (n.notice.kind) {
    case 'controllerConnected':
      return {
        title: t('notifications.controllerConnected'),
        sub: n.notice.name || t('toast.gamepadUnnamed'),
        tone: NoticeTone.Faint,
      }
    case 'updateReady':
      return {
        title: t('notifications.updateReady', { version: n.notice.version }),
        sub: t('notifications.updateReadySub'),
        tone: NoticeTone.Accent,
      }
    case 'news':
      return {
        title: t('notifications.news', { version: n.notice.version }),
        sub: t('notifications.newsSub'),
        tone: NoticeTone.Faint,
      }
  }
}

/** Where choosing a notification leads, besides marking it read: the «Novità» page for a new
 * version's notice (#209); nowhere for the others. */
export const noticeJump = (n: Notification): 'news' | null =>
  n.notice.kind === 'news' ? 'news' : null

/** The phone's page (#212): the update notice carries «Aggiorna l’app» while its version is the
 * one offered or on its way (`offered`: useUpdateOffer's, null when none), put off with «Più
 * tardi» or not; a notice of another version, or one installed, is only words. */
export const offersUpdate = (n: Notification, offered: string | null): boolean =>
  n.notice.kind === 'updateReady' && offered !== null && n.notice.version === offered

/** Consecutive notices of one kind with the same values, shown as one row (#229). The list is
 * newest first, so `n` is the newest of them (its time shows); the stored list is unchanged. */
export interface NoticeGroup {
  n: Notification
  /** Every notice the row stands for, newest first. */
  ids: number[]
  /** The ones among them not read yet: what choosing the row marks. */
  unreadIds: number[]
  /** Read when each of them is. */
  read: boolean
}

export function groupNotices(list: readonly Notification[]): NoticeGroup[] {
  const groups: NoticeGroup[] = []
  let key = ''
  for (const n of list) {
    const k = JSON.stringify(n.notice)
    const last = groups[groups.length - 1]
    if (last && k === key) {
      last.ids.push(n.id)
      if (!n.read) {
        last.unreadIds.push(n.id)
        last.read = false
      }
    } else {
      groups.push({ n, ids: [n.id], unreadIds: n.read ? [] : [n.id], read: n.read })
      key = k
    }
  }
  return groups
}

export const unreadCount = (list: readonly Notification[]) => list.filter(n => !n.read).length

/** The bell's badge: the count, «99+» past it; empty when nothing is unread (no badge). */
export function badgeText(unread: number): string {
  if (unread <= 0) return ''
  return unread > 99 ? '99+' : String(unread)
}

/** Under an hour: «5 minuti fa»; else the day and time (`time`: «oggi alle 09:12», «ieri…»). */
export function noticeWhen(
  at: number,
  now: number,
  labels: { ago: (at: number, now: number) => string; time: (at: number, now: number) => string },
): string {
  return now - at < 3_600_000 ? labels.ago(at, now) : labels.time(at, now)
}
