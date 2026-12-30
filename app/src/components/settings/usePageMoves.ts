// The moves between Settings' pages: a category picked, the phone's list and its way back, and the
// shell's place following to and from «Controller e tastiera».
import { nextTick, ref, watch } from 'vue'
import { forgetResults, reopenResults } from '@/components/search/useSearch'
import type { GameFocus } from '@/lib/gameDetails'
import { focusInitial } from '@/nav'
import { OVERVIEW } from './settingsPage'
import { PAD, SPACE, type NavPage } from './settingsNav'
import type { SettingsPlace } from './useSettingsPlace'

export type ControlsArrival = { game: GameFocus | null; keyboard?: boolean }

export function usePageMoves(
  place: SettingsPlace,
  shell: {
    inControls: () => boolean | undefined
    arrival: () => ControlsArrival | null | undefined
    openControls: () => void
    leaveControls: (page: string | null) => void
  },
  to: {
    dropSubpage: () => void
    backToResults: () => boolean
    /** «Spazio», picked from the phone's list, is opened as its row does. */
    openSpace: () => void
    /** The folded row the page opens from (a11-104). */
    parent: () => NavPage | null | undefined
  },
) {
  const { page, listOpen, oneColumn, root, pageColumn, mainBox } = place

  /** A page the user picks (the SideNav, the overview, the phone's list): Back no longer leads to
   * the search's results a setting was opened from. */
  function pickPage(p: string) {
    place.returnTo.value = null
    forgetResults()
    pick(p)
  }
  function pick(p: string) {
    place.waiter.stop()
    place.findRow.value = null
    page.value = p
    to.dropSubpage()
    place.query.value = ''
    place.onlyChanged.value = false
    listOpen.value = false
    place.lit.value = null
    place.aside.value = null
    if (p === PAD && !shell.inControls()) shell.openControls()
    else if (p !== PAD && shell.inControls()) shell.leaveControls(p)
    void nextTick(() => place.scrollBox()?.scrollTo({ top: 0 }))
  }
  /** A page picked from a row inside the page shown («Avanzate»'s list, «Altrove»): the row goes
   * with the page, so the focus goes into the new page, never to `<body>`. */
  function pickInPage(p: string) {
    pickPage(p)
    void nextTick(() => pageColumn.value && focusInitial(pageColumn.value))
  }
  /** Where the phone's list was scrolled when a page opened over it: it comes back there. */
  let listScroll = 0
  /** The phone's list: the page opens over it and the focus goes into it (its way back on top), as
   * the list's row that had it is gone. */
  function pickFromList(p: string) {
    listScroll = mainBox.value?.scrollTop ?? 0
    if (p === SPACE) return to.openSpace()
    pickPage(p)
    void nextTick(() => pageColumn.value && focusInitial(pageColumn.value))
  }
  /** The phone's way back from a page: to the search's results when the page was opened from them
   * (a13-001, useSearch.ts `reopenResults`), else to the list. */
  function backFromPage() {
    if (to.backToResults() || reopenResults()) return
    const up = to.parent()
    if (!up) return showList()
    // A page of «Avanzate»: back to its list, on the page's row.
    const from = page.value
    pickPage(up.id)
    void nextTick(() =>
      pageColumn.value?.querySelector<HTMLElement>(`[data-settings-page="${from}"]`)?.focus(),
    )
  }
  /** The phone, from a page: back to the list where it was, on that page's row, in view. */
  function showList() {
    listOpen.value = true
    if (shell.inControls()) shell.leaveControls(null)
    void nextTick(() => {
      if (mainBox.value) mainBox.value.scrollTop = listScroll
      const row = root.value?.querySelector<HTMLElement>(
        '[data-slot="ed-item"][aria-current="page"]',
      )
      if (!row) return
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    })
  }

  // The shell's place moved to or from «Controller e tastiera» (a jump, the phone bar's back).
  // A new arrival (a jump to C02…) mounts its page again, to read it; a plain pick mounts it once.
  const controlsVisit = ref(0)
  watch(shell.arrival, a => {
    if (!a) return
    controlsVisit.value++
    // A jump from a result of this mount: the search is left behind.
    place.returnTo.value = null
    place.findRow.value = null
    place.query.value = ''
  })
  watch(shell.inControls, on => {
    if (on) {
      if (page.value !== PAD) pick(PAD)
    } else if (page.value === PAD) {
      if (oneColumn.value) showList()
      else pick(OVERVIEW)
    } else return
    if (shell.arrival()) return
    // The shell moved and kept this mount: a focus gone with the part left goes to its category.
    void nextTick(() => {
      if (document.activeElement !== document.body || !root.value) return
      if (oneColumn.value) focusInitial(root.value)
      else place.focusCategory()
    })
  })

  return { pick, pickPage, pickInPage, pickFromList, backFromPage, showList, controlsVisit }
}
