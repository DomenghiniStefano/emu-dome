// A search result opened on its own page, and B back from there to the results.
import { nextTick } from 'vue'
import { forgetResults } from '@/components/search/useSearch'
import type { SettingKey } from '@/emu'
import { focusInitial } from '@/nav'
import { PAD } from './settingsNav'
import type { SettingsPlace } from './useSettingsPlace'

export function useResultsReturn(
  place: SettingsPlace,
  to: {
    lightRow: (key: SettingKey) => Promise<boolean>
    hasSubpage: () => boolean
    dropSubpage: () => void
    inControls: () => boolean | undefined
    openControls: () => void
    leaveControls: (page: string | null) => void
  },
) {
  const { page, query, returnTo, searchOpen, pageColumn, root } = place

  async function openResult(key: SettingKey) {
    returnTo.value = { query: query.value, key, from: page.value }
    forgetResults()
    searchOpen.value = false
    if (await to.lightRow(key)) return
    if (!to.hasSubpage() && pageColumn.value) focusInitial(pageColumn.value)
  }
  /** False when the page shown was not opened from a result. */
  function backToResults(): boolean {
    if (!returnTo.value || place.searching.value) return false
    const { query: q, key, from } = returnTo.value
    returnTo.value = null
    place.waiter.stop()
    to.dropSubpage()
    place.aside.value = null
    place.lit.value = null
    place.findRow.value = null
    // The page the search ran over, and the shell's place with it.
    page.value = from
    if (from === PAD && !to.inControls()) to.openControls()
    else if (from !== PAD && to.inControls()) to.leaveControls(null)
    place.listOpen.value = true
    // The phone's search screen is open again: emptying its field leaves it open.
    searchOpen.value = true
    query.value = q
    void nextTick(() =>
      root.value?.querySelector<HTMLElement>(`[data-result-key="${key}"]`)?.focus(),
    )
    return true
  }

  return { openResult, backToResults }
}
