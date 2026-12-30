// The rows' buttons that open a page: «Licenze», «Novità» and «Cartelle dei giochi» in the page's
// place, «Spazio» as its category; each closed goes back to the row, or to the screen that opened
// it (`editRow`).
import { nextTick } from 'vue'
import type { SettingKey } from '@/emu'
import { loadSchema } from '@/lib/settingsModel'
import { focusInitial } from '@/nav'
import { SPACE } from './settingsNav'
import { ASIDE_ROWS, type SettingsPlace } from './useSettingsPlace'

export function useAsidePages(
  place: SettingsPlace,
  to: {
    pick: (page: string) => void
    showList: () => void
    backToResults: () => boolean
    chooseBackground: () => unknown
    leave: () => void
  },
) {
  const { oneColumn, pageColumn, root, aside, asideRow } = place

  // Opened for another section's button (`editRow`: C01's «Controlli touch», E13's «Gestisci lo
  // spazio»), the editor or page goes back there when closed, once (#144); opened from this
  // section's own row it stays here.
  let openedFromElsewhere = false
  function fromElsewhere() {
    openedFromElsewhere = true
  }
  function leaveOnClose(): boolean {
    if (!openedFromElsewhere) return false
    openedFromElsewhere = false
    to.leave()
    return true
  }

  // `saves.space` (#29) opens the «Spazio» category. Another row's `choose` is the background
  // image's picker.
  function choose(key: SettingKey) {
    if (key === 'saves.space') {
      to.pick(SPACE)
      // The row that opened it is gone with its page, and «Spazio»'s own controls arrive with its
      // data: on the desk and in TV the focus goes to its category (where B from it leads too); on
      // the phone to its first control, the way back on top, which StoragePage draws once its
      // useDeviceLayout has read the (cached) schema after its mount.
      if (!oneColumn.value) void nextTick(place.focusCategory)
      else
        void loadSchema()
          .then(() => nextTick())
          .then(() => pageColumn.value && focusInitial(pageColumn.value))
      return
    }
    const page = ASIDE_ROWS[key]
    if (!page) return to.chooseBackground()
    asideRow.value = key
    aside.value = page
  }
  function closeAside() {
    if (place.returnTo.value?.over === 'folders' && aside.value === 'folders' && to.backToResults())
      return
    aside.value = null
    if (leaveOnClose()) return
    void nextTick(() =>
      root.value
        ?.querySelector<HTMLElement>(`[data-setting-key="${asideRow.value}"] button`)
        ?.focus(),
    )
  }
  /** «Spazio» closed (B at its root): back to its category, or to where it was opened from. */
  function closeSpace() {
    if (leaveOnClose()) return
    if (oneColumn.value) to.showList()
    else place.focusCategory()
  }

  return { choose, closeAside, closeSpace, leaveOnClose, fromElsewhere }
}
