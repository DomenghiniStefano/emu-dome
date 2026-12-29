// X03's list as rows (#386), shared by the bell's Popover (desktop) and the phone's Notifiche page:
// the filter (Tutte / Da fare / Non lette) with its counts, the groups Oggi / Prima (Ridisegno 2 ·
// 14: «Oggi» says the time alone, «Prima» the day and time), each notification in words, and what
// its button does: «Riprova» pushes the game's saves again, «Scegli» asks G04, «Aggiorna» installs
// the update offered, «Mostra» / «Leggi» / the settings open the shell's place. Any action marks
// the notification read; a row's × removes it, «Elimina le lette» the read ones. `now` is read
// at each opening (`refresh`) and whenever the list changes, so the groups follow the day.
import { computed, ref, watch } from 'vue'
import type { Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { clockLabel, whenLabel } from '@/i18n/labels'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useUpdateOffer } from '@/composables/useUpdateOffer'
import type { Jump } from '@/components/shell/route'
import { useShellJump } from '@/components/shell/useShellJump'
import { retryPush } from '@/components/cloud/cloudState'
import { useCloudSync } from '@/components/cloud/useCloudSync'
import {
  filterCounts,
  filterNotices,
  localDay,
  noticeSections,
  noticeView,
  offersUpdate,
  type NoticeAction,
  type NoticeFilter,
} from './notifications'
import { useNotifications } from './useNotifications'

export function useNoticeRows() {
  const i18n = useI18n()
  const { list, unread, markRead, markAllRead, remove, clearRead, clearAll } = useNotifications()
  const jump = useShellJump()
  const offer = useUpdateOffer()
  const sync = useCloudSync()
  // The no-audio notice's words and button follow the device (a phone has no output to choose).
  const { device } = useDeviceLayout()

  const now = ref(Date.now())
  const refresh = () => (now.value = Date.now())
  // A notice arriving or going reads the clock again: a page left open overnight (the phone's
  // Notifiche) never files a new one under «Prima» with yesterday's still under «Oggi».
  watch(list, refresh)
  const filter = ref<NoticeFilter>('all')
  /** The notifications whose button is working (each turns until its action answers; the
   * others stay usable meanwhile). */
  const acting = ref<ReadonlySet<number>>(new Set())

  const row = (n: Notification) => {
    const view = noticeView(n, i18n, device.value)
    const today = localDay(n.at) === localDay(now.value)
    return {
      n,
      view,
      when: today ? clockLabel(n.at, now.value) : whenLabel(n.at, now.value),
      // The game it is about leads its text (the package draws no game's notice: its name kept).
      text: [view.gameTitle, view.text].filter(Boolean).join(' · '),
      // «Aggiorna» only while that version is the one offered; else the update row is words.
      action:
        view.action === 'update' && !offersUpdate(n, offer.version.value) ? null : view.action,
    }
  }
  const counts = computed(() => filterCounts(list.value))
  const sections = computed(() =>
    noticeSections(filterNotices(list.value, filter.value), now.value).map(s => ({
      key: s.key,
      rows: s.items.map(row),
    })),
  )

  /** Marks `n` read (choosing its row). */
  async function open(n: Notification) {
    if (!n.read) await markRead(n.id)
  }

  /** Carries out `n`'s action; true when it led elsewhere (the caller closes its list). */
  async function act(n: Notification, action: NoticeAction): Promise<boolean> {
    if (acting.value.has(n.id)) return false
    acting.value = new Set([...acting.value, n.id])
    try {
      await open(n)
      return await run(n, action)
    } finally {
      acting.value = new Set([...acting.value].filter(id => id !== n.id))
    }
  }

  async function run(n: Notification, action: NoticeAction): Promise<boolean> {
    const game = noticeView(n, i18n).game
    switch (action) {
      case 'retryPush':
        // Its bar at the bottom of the shell follows the push and says how it ended.
        if (game) await retryPush(game)
        return false
      case 'chooseConflict':
        // G04 opens over the list; a conflict already settled asks nothing (the status follows).
        if (game) await sync.choose(game)
        return false
      case 'update':
        await offer.restart()
        return false
      case 'showLibrary':
        return go('library')
      case 'readNews':
        return go('news')
      case 'audioSettings':
      case 'audioLatency':
        // The shell picks the row by the device (route.ts `jumpTo`: the output, or the latency).
        return go('audioSettings')
      case 'videoSettings':
        return go('videoSettings')
    }
  }

  function go(to: Jump): boolean {
    if (!jump) return false
    jump(to)
    return true
  }

  return {
    sections,
    counts,
    filter,
    setFilter: (f: NoticeFilter) => (filter.value = f),
    unread,
    acting,
    /** One notification as a row (the banners'). */
    rowOf: row,
    refresh,
    open,
    act,
    remove: (n: Notification) => remove([n.id]),
    markAllRead,
    clearRead,
    clearAll,
  }
}
