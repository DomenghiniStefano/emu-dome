// X03, the notification centre (#386): what each notification says (its code and values from
// Rust, `Notice`, turned into words here), its icon, tone and action, the Oggi / Prima groups,
// the filters, when it happened, and the bell's count. Pure.
import type { GameId, Notification, SettingDevice } from '@/emu'
import type { useI18n } from '@/i18n/typed'

/** The colour of a notification's type icon. */
export const NoticeTone = {
  /** Something offered (an update ready). */
  Accent: 'accent',
  /** Something to look at (saves not uploaded, two versions). */
  Warning: 'warning',
  /** Something not working (audio, video, controllers). */
  Danger: 'danger',
  /** A fact (played elsewhere, games found, news). */
  Faint: 'faint',
} as const
export type NoticeTone = (typeof NoticeTone)[keyof typeof NoticeTone]

/** What a notification's button does (useNoticeRows carries it out). */
export type NoticeAction =
  | 'retryPush'
  | 'chooseConflict'
  | 'update'
  | 'showLibrary'
  | 'readNews'
  | 'audioSettings'
  /** The phone's way to the audio settings: it has no output to choose, its latency row opens. */
  | 'audioLatency'
  | 'videoSettings'

/** The type's icon (the component maps it to a Lucide icon). */
export type NoticeIcon =
  | 'cloudOff'
  | 'versions'
  | 'devices'
  | 'library'
  | 'sync'
  | 'update'
  | 'news'
  | 'audio'
  | 'video'
  | 'controller'
  | 'data'
  // The lines of the Cloud's «Attività» alone (`isHistory`).
  | 'upload'
  | 'download'
  | 'settings'
  | 'failed'

/** One notification in words. */
export interface NoticeView {
  title: string
  /** The game it is about (its cover shows), null for the others. */
  game: GameId | null
  gameTitle: string | null
  text: string
  icon: NoticeIcon
  tone: NoticeTone
  action: NoticeAction | null
}

/** `t`, with a count as its third argument for a plural. */
type Words = Pick<ReturnType<typeof useI18n>, 't'>

type Part = Extract<Notification['notice'], { kind: 'problem' }>['part']
const PROBLEM_ICON: Record<Part, NoticeIcon> = {
  audio: 'audio',
  video: 'video',
  controllers: 'controller',
  data: 'data',
}
const PROBLEM_ACTION: Record<Part, NoticeAction | null> = {
  audio: 'audioSettings',
  video: 'videoSettings',
  controllers: null,
  data: null,
}

/** What a sync moved, in words: each side alone says its count with a plural, both say both. */
function syncDoneText(uploaded: number, downloaded: number, t: Words['t']): string {
  if (uploaded > 0 && downloaded > 0) {
    return t('notifications.kind.syncDone.both', { uploaded, downloaded })
  }
  if (uploaded > 0) return t('notifications.kind.syncDone.uploaded', { n: uploaded }, uploaded)
  return t('notifications.kind.syncDone.downloaded', { n: downloaded }, downloaded)
}

type Kind = Notification['notice']['kind']
const HISTORY: ReadonlySet<Kind> = new Set<Kind>(['savesSynced', 'settingsSynced', 'syncFailed'])

/** A line of the sync's history (Rust's `Notice::is_log`): «Attività» shows it, the bell does not. */
export const isHistory = (n: Notification) => HISTORY.has(n.notice.kind)

/** What a game's saves moved, in words with no full stop, as «Attività» draws them. */
function savesMovedText(uploaded: number, downloaded: number, t: Words['t']): string {
  if (uploaded > 0 && downloaded > 0) {
    return t('notifications.kind.savesSynced.both', { uploaded, downloaded })
  }
  if (uploaded > 0) return t('notifications.kind.savesSynced.uploaded', { n: uploaded }, uploaded)
  return t('notifications.kind.savesSynced.downloaded', { n: downloaded }, downloaded)
}

function movedIcon(uploaded: number, downloaded: number): NoticeIcon {
  if (uploaded > 0 && downloaded > 0) return 'sync'
  return uploaded > 0 ? 'upload' : 'download'
}

/** `device`: the schema's; on a phone the no-audio notice says what its button does there (no
 * output to choose: the audio settings open on the latency). */
export function noticeView(
  n: Notification,
  { t }: Words,
  device: SettingDevice | null = null,
): NoticeView {
  const none = { game: null, gameTitle: null, action: null }
  const notice = n.notice
  switch (notice.kind) {
    case 'savesNotUploaded':
      return {
        title: t('notifications.kind.savesNotUploaded.title'),
        game: notice.game,
        gameTitle: notice.title,
        text: t('notifications.kind.savesNotUploaded.text'),
        icon: 'cloudOff',
        tone: NoticeTone.Warning,
        action: 'retryPush',
      }
    case 'savesConflict':
      return {
        title: t('notifications.kind.savesConflict.title'),
        game: notice.game,
        gameTitle: notice.title,
        text: t('notifications.kind.savesConflict.text'),
        icon: 'versions',
        tone: NoticeTone.Warning,
        action: 'chooseConflict',
      }
    case 'playedElsewhere': {
      const minutes = Number(notice.minutes)
      return {
        title: t('notifications.kind.playedElsewhere.title', { device: notice.device }),
        game: notice.game,
        gameTitle: notice.title,
        text: t('notifications.kind.playedElsewhere.text', { n: minutes }, minutes),
        icon: 'devices',
        tone: NoticeTone.Faint,
        action: null,
      }
    }
    case 'gamesFound':
      return {
        ...none,
        title: t('notifications.kind.gamesFound.title', { n: notice.count }, notice.count),
        text: t('notifications.kind.gamesFound.text'),
        icon: 'library',
        tone: NoticeTone.Faint,
        action: 'showLibrary',
      }
    case 'syncDone':
      return {
        ...none,
        title: t('notifications.kind.syncDone.title'),
        text: syncDoneText(notice.uploaded, notice.downloaded, t),
        icon: 'sync',
        tone: NoticeTone.Faint,
        action: null,
      }
    case 'savesSynced': {
      const moved = savesMovedText(notice.uploaded, notice.downloaded, t)
      return {
        title: moved,
        game: notice.game,
        gameTitle: notice.title,
        text: moved,
        icon: movedIcon(notice.uploaded, notice.downloaded),
        tone: NoticeTone.Faint,
        action: null,
      }
    }
    case 'settingsSynced': {
      const files = notice.uploaded + notice.downloaded
      return {
        ...none,
        title: t('notifications.kind.settingsSynced.title'),
        text: t('notifications.kind.settingsSynced.text', { n: files }, files),
        icon: 'settings',
        tone: NoticeTone.Faint,
      }
    }
    case 'syncFailed':
      return {
        ...none,
        title: t('notifications.kind.syncFailed.title'),
        text: t(`notifications.kind.syncFailed.reason.${notice.reason}`),
        icon: 'failed',
        tone: NoticeTone.Warning,
      }
    case 'updateReady':
      return {
        ...none,
        title: t('notifications.kind.updateReady.title', { version: notice.version }),
        text: t('notifications.kind.updateReady.text'),
        icon: 'update',
        tone: NoticeTone.Accent,
        action: 'update',
      }
    case 'news':
      return {
        ...none,
        title: t('notifications.kind.news.title', { version: notice.version }),
        text: t('notifications.kind.news.text'),
        icon: 'news',
        tone: NoticeTone.Faint,
        action: 'readNews',
      }
    case 'problem':
      if (notice.part === 'audio' && device === 'phone')
        return {
          ...none,
          title: t('notifications.kind.problem.audio.title'),
          text: t('notifications.kind.problem.audio.textPhone'),
          icon: PROBLEM_ICON.audio,
          tone: NoticeTone.Danger,
          action: 'audioLatency',
        }
      return {
        ...none,
        title: t(`notifications.kind.problem.${notice.part}.title`),
        text: t(`notifications.kind.problem.${notice.part}.text`),
        icon: PROBLEM_ICON[notice.part],
        tone: NoticeTone.Danger,
        action: PROBLEM_ACTION[notice.part],
      }
    case 'controllerConnected':
      return {
        ...none,
        title: t('notifications.kind.controllerConnected.title'),
        text: notice.name || t('toast.gamepadUnnamed'),
        icon: 'controller',
        tone: NoticeTone.Faint,
      }
  }
}

/** «Da fare»: an open matter (it leaves once settled, Rust's `resolve`) or an update to install. */
export function isToDo(n: Notification): boolean {
  switch (n.notice.kind) {
    case 'savesNotUploaded':
    case 'savesConflict':
    case 'problem':
    case 'updateReady':
      return true
    case 'playedElsewhere':
    case 'gamesFound':
    case 'syncDone':
    case 'news':
    case 'controllerConnected':
    case 'savesSynced':
    case 'settingsSynced':
    case 'syncFailed':
      return false
  }
}

export type NoticeFilter = 'all' | 'todo' | 'unread'

export function filterNotices(list: readonly Notification[], f: NoticeFilter): Notification[] {
  switch (f) {
    case 'all':
      return [...list]
    case 'todo':
      return list.filter(isToDo)
    case 'unread':
      return list.filter(n => !n.read)
  }
}

export const unreadCount = (list: readonly Notification[]) => list.filter(n => !n.read).length

export const filterCounts = (list: readonly Notification[]): Record<NoticeFilter, number> => ({
  all: list.length,
  todo: list.filter(isToDo).length,
  unread: unreadCount(list),
})

export type NoticeSectionKey = 'today' | 'earlier'
export interface NoticeSection {
  key: NoticeSectionKey
  items: Notification[]
}

/** The device's own calendar day of a time: the list is read where it is shown. */
export const localDay = (ms: number) => new Date(ms).toDateString()

/**
 * Ridisegno 2 · 14 (package SCHERMATE.md «13», `a13-006`): two groups by the day it happened,
 * «Oggi» and «Prima» (what is to do is a filter, no longer a section); newest first as the list
 * is, an empty group left out. `dayOf` names a time's day.
 */
export function noticeSections(
  list: readonly Notification[],
  now: number,
  dayOf: (ms: number) => string = localDay,
): NoticeSection[] {
  const today = dayOf(now)
  const keyOf = (n: Notification): NoticeSectionKey => (dayOf(n.at) === today ? 'today' : 'earlier')
  const order: NoticeSectionKey[] = ['today', 'earlier']
  return order
    .map(key => ({ key, items: list.filter(n => keyOf(n) === key) }))
    .filter(s => s.items.length > 0)
}

/** The update row: «Aggiorna» while its version is the one offered or on its way (`offered`:
 * useUpdateOffer's, null when none); a notice of another version is only words. */
export const offersUpdate = (n: Notification, offered: string | null): boolean =>
  n.notice.kind === 'updateReady' && offered !== null && n.notice.version === offered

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
