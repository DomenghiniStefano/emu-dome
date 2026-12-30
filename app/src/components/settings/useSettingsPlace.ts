// Where Settings is: the page, the phone's list or search over it, the page open over the page's
// place, the row lit, the search to go back to, and the elements those are found in. State only;
// the moves between places are usePageMoves', useSubpages', useAsidePages', useLitRow' and
// useResultsReturn's.
import { computed, onBeforeUnmount, provide, ref, shallowRef, toRef, watch } from 'vue'
import type { SettingKey } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { LIT_ROW } from './litRow'
import { rowWaiter } from './rowFocus'
import { OVERVIEW } from './settingsPage'
import { PAD } from './settingsNav'
import { settingsPane } from './settingsPane'
import { settingsSearch } from './settingsSearch'
import type { Subpage } from './settingsSubpages'

export type AsidePage = 'licences' | 'news' | 'folders'
/** The rows whose button opens a page in the page's place (`about.lic` #44, `about.news` #209,
 * `library.folders` #471). */
export const ASIDE_ROWS: Partial<Record<SettingKey, AsidePage>> = {
  'about.lic': 'licences',
  'about.news': 'news',
  'library.folders': 'folders',
}

export function useSettingsPlace(mount: { inControls?: boolean; startPage?: string | null }) {
  const page = ref(mount.inControls ? PAD : (mount.startPage ?? OVERVIEW))
  const onlyChanged = ref(false)
  // The search's words: on the computer the top bar's field (settingsSearch.ts, a11-033), on the
  // phone the field over the list; emptied when Settings opens and when it closes.
  const query = toRef(settingsSearch, 'query')
  query.value = ''
  onBeforeUnmount(() => (query.value = ''))
  const searching = computed(() => query.value.trim() !== '')

  // ---- Layout: one column on the phone, upright and on its side
  const layout = useDeviceLayout()
  const oneColumn = computed(() => layout.touchDensity.value && !uiMode.tv)
  const listOpen = ref(!mount.inControls && !mount.startPage)
  /** The phone's search has its own screen (a11-221): opened by its field over the list, closed
   * by its way back. */
  const searchOpen = ref(false)
  const searchScreen = computed(() => oneColumn.value && (searchOpen.value || searching.value))
  const pane = computed(() => settingsPane(oneColumn.value, listOpen.value, searchScreen.value))

  const root = ref<HTMLElement | null>(null)
  const pageColumn = ref<HTMLElement | null>(null)
  /** The phone's one scrolling column (the list, then a page); the desk's page column scrolls
   * alone. */
  const mainBox = ref<HTMLElement | null>(null)
  const scrollBox = () => (oneColumn.value ? mainBox.value : pageColumn.value)
  /** The current category in the SideNav (TV's B from the page, «Spazio» closed on the desk). */
  function focusCategory() {
    root.value?.querySelector<HTMLElement>('[data-slot="ed-sidenav__item"][aria-current]')?.focus()
  }

  // X01: the row the search opened this section for, ringed (SettingRow `highlighted`) and
  // focused, on its page; the ring goes when the focus leaves the row.
  const lit = ref<SettingKey | null>(null)
  provide(LIT_ROW, lit)
  /** The row «Controller e tastiera» is opened for (its `find`). */
  const findRow = ref<SettingKey | null>(null)
  const waiter = rowWaiter(() => root.value)
  onBeforeUnmount(waiter.stop)

  const aside = ref<AsidePage | null>(null)
  /** The row that opened it: its button is drawn again with the page, so it is found by its key. */
  const asideRow = ref<SettingKey | null>(null)

  /** The search a result was opened from: B on its page goes back to it, until another search is
   * typed. `from`: the page it ran over; `over`: the page the result opened over its own (under
   * Cloud, or «Cartelle dei giochi»), whose way back is to the results too. */
  const returnTo = shallowRef<{
    query: string
    key: SettingKey
    from: string
    over?: Subpage | 'folders'
  } | null>(null)
  /** The result opened `over`. */
  function openedOver(over: Subpage | 'folders') {
    if (returnTo.value) returnTo.value = { ...returnTo.value, over }
  }
  watch(query, q => {
    if (q.trim()) returnTo.value = null
  })

  return {
    page,
    onlyChanged,
    query,
    searching,
    layout,
    oneColumn,
    listOpen,
    searchOpen,
    searchScreen,
    pane,
    root,
    pageColumn,
    mainBox,
    scrollBox,
    focusCategory,
    lit,
    findRow,
    waiter,
    aside,
    asideRow,
    returnTo,
    openedOver,
  }
}

export type SettingsPlace = ReturnType<typeof useSettingsPlace>
