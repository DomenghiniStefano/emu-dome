// The pages under Salvataggi and Cloud (#497), shown in the page's place: which one is open, where
// its B goes back, and the rows' jumps that land on one of them.
import { nextTick, ref } from 'vue'
import { cloud, signInState } from '@/components/cloud/cloudState'
import type { SettingsSub } from '@/components/shell/route'
import { provideShellJump, useShellJump } from '@/components/shell/useShellJump'
import type { GameId } from '@/emu'
import { focusInitial } from '@/nav'
import { SettingsPane } from './settingsPane'
import { isCloudPage, LOCAL_JUMPS, ROUTE_SUBPAGES, type Subpage } from './settingsSubpages'
import type { SettingsPlace } from './useSettingsPlace'

export function useSubpages(
  place: SettingsPlace,
  mount: { sub?: SettingsSub | null; saveGame?: GameId | null; subReturned?: boolean },
  to: {
    /** Back to the search's results; false when there is none. */
    backToResults: () => boolean
    pickPage: (page: string) => void
    leave: () => void
  },
) {
  const subpage = ref<Subpage | null>(mount.sub ? ROUTE_SUBPAGES[mount.sub] : null)
  /** The game an arriving import is for (a game's details' «Importa…»); none once it closes. */
  const saveGame = ref<GameId | null>(mount.sub === 'importSave' ? (mount.saveGame ?? null) : null)
  /** Opened for another screen's button: its B goes back there (`leave`), as SavesView did. */
  let subArrived = subpage.value !== null && !mount.subReturned
  /** «Importa» from «Tutti i salvataggi»: B comes back to it. */
  let subUnder: Subpage | null = null
  /** The row that opened the subpage and where the page was scrolled: both come back on close. */
  let subRow: Element | null = null
  let subScroll = 0

  function openSubpage(s: Subpage) {
    if (subpage.value) subUnder = subpage.value
    else {
      subRow = document.activeElement
      subScroll = place.scrollBox()?.scrollTop ?? 0
    }
    place.scrollBox()?.scrollTo({ top: 0 })
    subpage.value = s
  }
  async function closeSubpage() {
    if (subpage.value && place.returnTo.value?.over === subpage.value && to.backToResults()) return
    saveGame.value = null
    if (subUnder) {
      subpage.value = subUnder
      subUnder = null
      return
    }
    subpage.value = null
    if (subArrived) {
      subArrived = false
      to.leave()
      return
    }
    await nextTick()
    const box = place.scrollBox()
    if (box) box.scrollTop = subScroll
    if (subRow instanceof HTMLElement && subRow.isConnected) subRow.focus({ preventScroll: true })
    else if (place.pageColumn.value) focusInitial(place.pageColumn.value)
  }
  /** A page picked (the SideNav, the search, the overview), the one shown included: the subpage
   * was that page's and goes (`pick`). */
  function dropSubpage() {
    subpage.value = null
    subUnder = null
    subArrived = false
    saveGame.value = null
  }
  /** A Cloud page needs the sign-in: signed out (or not known yet) the Cloud page itself, with
   * «Accedi con Google», stays. */
  const opens = (s: Subpage) =>
    !isCloudPage(s) || signInState(cloud.status, cloud.statusChecked) === 'in'

  // `saves.import`, `cloud.sgames`: their jump lands under a page of this section, carried out here
  // so B comes back to the row; the others are the shell's.
  const shellJump = useShellJump()
  if (shellJump)
    provideShellJump(j => {
      const local = LOCAL_JUMPS[j]
      if (!local) return shellJump(j)
      const row = document.activeElement
      // From another page, or a page under the phone's list: that page first.
      if (place.page.value !== local.page || place.pane.value === SettingsPane.List)
        to.pickPage(local.page)
      if (!opens(local.sub)) return
      void nextTick(() => {
        openSubpage(local.sub)
        subRow = row
      })
    })

  return { subpage, saveGame, openSubpage, closeSubpage, dropSubpage, opens }
}
