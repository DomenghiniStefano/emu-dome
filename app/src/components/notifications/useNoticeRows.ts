// X03's list as rows, shared by the bell's panel (desktop, TV) and the phone's notifications page
// (#212): each notification in words with when it happened, and what choosing one does (marked
// read; a new version's «Novità» notice opens that page, through the shell's jump). `now` is read
// once per opening (`refresh`): «5 minuti fa» does not tick while the list is shown.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { saveWhenLabel, timeAgoLabel } from '@/i18n/labels'
import { useShellJump } from '@/components/shell/useShellJump'
import { groupNotices, noticeJump, noticeView, noticeWhen, type NoticeGroup } from './notifications'
import { useNotifications } from './useNotifications'

export function useNoticeRows() {
  const { t } = useI18n()
  const { list, unread, markRead, markAllRead } = useNotifications()
  const jump = useShellJump()

  const now = ref(Date.now())
  const refresh = () => (now.value = Date.now())

  const rows = computed(() =>
    groupNotices(list.value).map(g => ({
      g,
      n: g.n,
      view: noticeView(g.n, { t }),
      when: noticeWhen(g.n.at, now.value, { ago: timeAgoLabel, time: saveWhenLabel }),
    })),
  )

  /** Marks every notice of the row read; true when it led elsewhere (the caller closes its list). */
  async function choose(g: NoticeGroup): Promise<boolean> {
    for (const id of g.unreadIds) await markRead(id)
    const to = noticeJump(g.n)
    if (!to || !jump) return false
    jump(to)
    return true
  }

  return { rows, unread, markAllRead, refresh, choose }
}
