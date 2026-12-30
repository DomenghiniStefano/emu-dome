// X01, the search everywhere and other screens' jumps: the page a setting's row is on, opened, and
// the row ringed and focused there (rowFocus.ts).
import { nextTick } from 'vue'
import { CLOUD_PAGE } from '@/components/shell/route'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { focusLitRow, rowOf } from './rowFocus'
import { onFoldersPage } from './settingsPage'
import { PAD, SPACE } from './settingsNav'
import { subpageForRow, type Subpage } from './settingsSubpages'
import { ASIDE_ROWS, type SettingsPlace } from './useSettingsPlace'

export function useLitRow(
  place: SettingsPlace,
  to: {
    schema: () => SettingsSchema | null
    entry: (key: SettingKey) => SettingEntry | undefined
    pick: (page: string) => void
    subpage: () => Subpage | null
    /** A Cloud subpage needs the sign-in. */
    opens: (s: Subpage) => boolean
    showSubpage: (s: Subpage) => void
    inControls: () => boolean | undefined
    openControls: () => void
  },
) {
  const { page, aside, asideRow, lit, root, waiter } = place

  function ring(key: SettingKey, el: HTMLElement) {
    lit.value = key
    focusLitRow(el)
  }
  /** False when the row is not drawn here yet, or not here at all (a computer's row on the phone):
   * the page's first focus then. `arrived`: the place is set already (`arriveAt`). */
  async function lightRow(key: SettingKey | null, arrived = false): Promise<boolean> {
    const e = key ? to.entry(key) : undefined
    const schema = to.schema()
    if (!e || !schema) return false
    if (!arrived) {
      to.pick(e.page)
      if (e.page === CLOUD_PAGE) await nextTick()
      placeUnder(e, schema)
    }
    if (e.page === PAD) place.findRow.value = e.key
    const ringWhenDrawn = () =>
      void waiter.whenDrawn(rowOf(e.key)).then(el => el && ring(e.key, el))
    if (e.page === CLOUD_PAGE) {
      if (to.subpage()) ringWhenDrawn()
      return false
    }
    await nextTick()
    const el = root.value?.querySelector<HTMLElement>(rowOf(e.key))
    if (el) ring(e.key, el)
    else if (e.page === PAD) ringWhenDrawn()
    return !!el
  }
  /** The page over a row's page that holds the row: a Cloud row's subpage (the page draws #497's,
   * not the catalogue's rows), a row of «Cartelle dei giochi» that page over Libreria (#471). */
  function placeUnder(e: SettingEntry, s: SettingsSchema) {
    if (e.page === CLOUD_PAGE) {
      const sub = subpageForRow(e.key)
      if (sub && to.opens(sub)) {
        to.showSubpage(sub)
        place.openedOver(sub)
      }
    } else if (s.sections.some(x => onFoldersPage(x) && x.keys.includes(e.key))) {
      asideRow.value = 'library.folders'
      aside.value = 'folders'
      place.openedOver('folders')
    }
  }
  /** Another screen's jump (`row`, with `editRow` its page opened), set before Settings first
   * draws: the section's slide brings in the target itself, never the phone's list first, and no
   * page of Settings slides in after it. `opensPage`: the row's page («Spazio», «Novità»…) is the
   * target. */
  function arriveAt(s: SettingsSchema, key: SettingKey, opensPage: boolean) {
    const e = s.entries.find(x => x.key === key)
    if (!e) return
    page.value = opensPage && key === 'saves.space' ? SPACE : e.page
    place.listOpen.value = false
    if (page.value === PAD && !to.inControls()) to.openControls()
    const over = opensPage ? ASIDE_ROWS[key] : undefined
    if (over) {
      asideRow.value = key
      aside.value = over
    } else placeUnder(e, s)
  }
  /** The ring goes when the focus leaves the row. */
  function unlight(e: FocusEvent) {
    if (!lit.value || !(e.target instanceof Element)) return
    const row = e.target.closest(rowOf(lit.value))
    if (row && !(e.relatedTarget instanceof Node && row.contains(e.relatedTarget))) lit.value = null
  }

  return { lightRow, arriveAt, unlight }
}
