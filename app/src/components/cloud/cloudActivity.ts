// The Cloud's «Attività» (frames r10-y06): what the sync did, newest first, from the notification
// centre: its history lines (a game's saves and the settings moved, a sync that did not go
// through) and the notices about the sync (saves not uploaded, two versions, a game played
// elsewhere). The centre's «sync done» is left out: the lines say it file by file. Pure.
import type { Notification } from '@/emu'
import type { NoticeView } from '@/components/notifications/notifications'
import type { useI18n } from '@/i18n/typed'

type Kind = Notification['notice']['kind']
const CLOUD_KINDS: ReadonlySet<Kind> = new Set<Kind>([
  'savesSynced',
  'settingsSynced',
  'syncFailed',
  'savesNotUploaded',
  'savesConflict',
  'playedElsewhere',
])

/** The notices about the sync, newest first. */
export function cloudActivity(list: readonly Notification[]): Notification[] {
  return list.filter(n => CLOUD_KINDS.has(n.notice.kind)).sort((a, b) => b.at - a.at)
}

type Words = Pick<ReturnType<typeof useI18n>, 't'>

/**
 * A row's title and second line, before its time. `wide` (the computer and TV, a10-013): a sync's
 * line is one sentence, about its game or the settings, with where the files went. The phone
 * (a10-012): the game or «Impostazioni», the files under it.
 */
export function activityText(
  n: Notification,
  view: NoticeView,
  { t }: Words,
  wide: boolean,
): { title: string; sub?: string } {
  const about = (title: string, what: string) => t('cloud.activity.about', { title, what })
  const notice = n.notice
  switch (notice.kind) {
    case 'savesSynced': {
      if (!wide) return { title: notice.title, sub: view.text }
      const { uploaded, downloaded } = notice
      let moved = view.text
      if (downloaded === 0) {
        moved = t('notifications.kind.savesSynced.uploadedDrive', { n: uploaded }, uploaded)
      } else if (uploaded === 0) {
        moved = t('notifications.kind.savesSynced.downloadedDrive', { n: downloaded }, downloaded)
      }
      return { title: about(notice.title, moved) }
    }
    case 'settingsSynced':
      return wide ? { title: about(view.title, view.text) } : { title: view.title, sub: view.text }
    default:
      return {
        title: view.gameTitle ? about(view.gameTitle, view.title) : view.title,
        sub: view.text,
      }
  }
}
