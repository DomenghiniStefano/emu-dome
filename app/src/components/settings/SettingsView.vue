<script setup lang="ts">
// The Settings section (Ridisegno 24; Screens r11 «Impostazioni», «Livelli delle impostazioni»,
// «Ricerca nelle impostazioni», «Controlli di riga», «Righe che aprono gli editor»): one host for
// every density.
// - Desk and TV: the SideNav of the categories on the left (Cloud and «Impostazioni più usate», then the groups with
//   their pages and changed counts; on the desk its head holds the section's title and the
//   search), the page on the right, scrolling by itself.
// - The phone, upright and on its side: one column, the list of the categories first
//   (SettingsList), a page over it with «‹ Impostazioni»; B / Android's back return to the list.
// A page built from the Rust schema (`settings_schema`: groups, sections, entries, and which rows
// show, `showIf` at the level edited) has its title and lead, the level it changes (SettingsScope)
// and a block per section; «Impostazioni più usate» is SettingsOverview; «Controller e tastiera» is the
// Controls section's page (components/controls, the shell's place `controls`); «Spazio» is
// storage/StoragePage. The level edited is useSettingsScope's, the values useSettingsValues', the
// choice of rows settingsPage.ts's, the categories settingsNav.ts's.
// «Controller e tastiera» is this same mount (the shell keys it with Settings), so a search, its
// results and the way back to them go across it.
// Controller: the shell's nav scope; L2 / R2 change level (this section's `level`; L1 / R1 stay
// the shell's, TV's sections). In TV the first
// page opens on «Impostazioni più usate» too (a11-003), B from the page goes back to its category, and ◀ ▶ change
// a switch or a short list in place (the Kit's SettingRow steps the radios and resets on X).
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  useId,
  watch,
  toRef,
  watchEffect,
  type Component,
} from 'vue'
import { useI18n } from '@/i18n/typed'
import type {
  ConsoleId,
  GameId,
  LibraryGame,
  SettingEntry,
  SettingKey,
  SettingRecent,
  SettingsSchema,
} from '@/emu'
import LicencesPage from '@/components/about/LicencesPage.vue'
import NewsPage from '@/components/about/NewsPage.vue'
import ControlsView from '@/components/controls/ControlsView.vue'
import CloudActivityPage from '@/components/cloud/CloudActivityPage.vue'
import CloudDevicesPage from '@/components/cloud/CloudDevicesPage.vue'
import CloudGamesPage from '@/components/cloud/CloudGamesPage.vue'
import CloudSettingsPage, { type CloudPage } from '@/components/cloud/CloudSettingsPage.vue'
import CloudSyncPage from '@/components/cloud/CloudSyncPage.vue'
import AllSavesPage from '@/components/saves/AllSavesPage.vue'
import ImportSavePage from '@/components/saves/ImportSavePage.vue'
import SavesSettingsPage from '@/components/saves/SavesSettingsPage.vue'
import { CLOUD_PAGE, SAVES_PAGE, type SettingsSub } from '@/components/shell/route'
import { provideShellJump, useShellJump } from '@/components/shell/useShellJump'
import { remapSteps } from '@/components/controls/remapSteps'
import StoragePage from '@/components/storage/StoragePage.vue'
import { STORAGE_FOOT } from '@/components/storage/storage'
import ScreenEditor from '@/components/screen-editor/ScreenEditor.vue'
import TouchEditor from '@/components/touch/TouchEditor.vue'
import { EVERY_SETTING, useSettingsChanged } from '@/composables/useSettingsChanged'
import { uiMode } from '@/composables/useUiMode'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useErrorSink } from '@/composables/useToasts'
import { Badge } from '@/design-system/components/badge'
import { Banner } from '@/design-system/components/banner'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { Input, InputType } from '@/design-system/components/input'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SectionPage } from '@/design-system/components/section-page'
import { SideNav, type SideNavGroup } from '@/design-system/components/sidenav'
import { useDsTexts } from '@/design-system/lib/texts'
import type { GameFocus } from '@/lib/gameDetails'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { keyboardSeen, showNavKeys } from '@/lib/inputMode'
import { keyWords, loadSchema, lockReason, msg, notYetWired } from '@/lib/settingsModel'
import { focusInitial, focusToward, ownsArrow, useNavSection } from '@/nav'
import LayoutConsoleChooser from './LayoutConsoleChooser.vue'
import {
  chosenTarget,
  directTarget,
  editorOf,
  type EditorTarget,
  type LayoutEditor,
} from './layoutEditors'
import SettingRowView from './SettingRow.vue'
import SpeedRangeRow from './SpeedRangeRow.vue'
import ScreenPicks from '@/components/quick-menu/ScreenPicks.vue'
import {
  pickChanges,
  screenPicks,
  setByHand,
  type ScreenPickId,
} from '@/components/quick-menu/screenPicks'
import ElsewhereBlock from './ElsewhereBlock.vue'
import {
  drawnByPage,
  isCloudPage,
  LOCAL_JUMPS,
  ROUTE_SUBPAGES,
  subpageForRow,
  type Subpage,
} from './settingsSubpages'
import { useCloudNavLine } from './useCloudNavLine'
import { settingsSearch } from './settingsSearch'
import { cloud, signInState } from '@/components/cloud/cloudState'
import FoldersPage from './FoldersPage.vue'
import OpeningLayoutRow from './OpeningLayoutRow.vue'
import { drawnOnPage } from './drawnOnPage'
import SettingsList from './SettingsList.vue'
import { LIT_ROW } from './litRow'
import SettingsResults from './SettingsResults.vue'
import { AppBarBack, useInnerPage } from '@/design-system/components/app-shell'
import { Text, TextTone } from '@/design-system/components/text'
import SettingsOverview from './SettingsOverview.vue'
import SettingsScope from './SettingsScope.vue'
import ScreensPreview from './ScreensPreview.vue'
import { screensPreview } from './previewModel'
import { foldedParent, foldedRow, navGroups, PAD, SPACE, type NavPage } from './settingsNav'
import { forgetResults, reopenResults } from '@/components/search/useSearch'
import {
  ELSEWHERE,
  INTROS,
  NO_FILTER,
  OVERVIEW,
  RESULTS,
  changedCount,
  onFoldersPage,
  pageNote,
  pageSections,
  RANGE_FAST,
  RANGE_SLOW,
  aboutOtherConsoles,
  rangedSpeeds,
  searchSections,
  withScreenBlock,
  shownOn,
  type ShownSection,
} from './settingsPage'
import { chosenList, neverReset, rowValue } from './settingRowModel'
import { innerSlide } from '@/components/shell/pageMotion'
import { listShown, settingsPane, SettingsPane } from './settingsPane'
import { tvSettingsKeys } from './tvSettingsKeys'
import { stepsInPlace, tvStep } from './tvStep'
import { useSettingsScope } from './useSettingsScope'
import { useSettingsValues } from './useSettingsValues'

const props = defineProps<{
  /** L06 «Apri tutte le impostazioni di questo gioco»: the game this section opened for (the
   * shell's route, read on mount). */
  game: GameFocus | null
  /** X01, the search everywhere: the setting whose page opens with its row lit (read on mount). */
  row?: SettingKey | null
  /** With `row`: its layout editor or page opened at once (C01's «Controlli touch» →
   * `touch.tedit`, #112; E13's «Libera spazio» → `saves.space`), as its button would. */
  editRow?: boolean
  /** The shell's place is «Controller e tastiera» (`controls`): its page is shown. */
  inControls?: boolean
  /** That place's arrival (Game details › Controlli, a jump to C02), read when its page mounts. */
  controlsArrival?: { game: GameFocus | null; keyboard?: boolean } | null
  /** The page to open on (read on mount): picked from «Controller e tastiera», or the page `sub`
   * is under. */
  startPage?: string | null
  /** A page under Salvataggi or Cloud opened at once, for another screen's button (read on mount):
   * its B goes back there. */
  sub?: SettingsSub | null
  /** With `sub` «importSave»: the game the save is for. */
  saveGame?: GameId | null
  /** `sub` shown again by Back (a game's details opened from «Tutti i salvataggi»): its B stays
   * here. */
  subReturned?: boolean
}>()
const emit = defineEmits<{
  /** «Controller e tastiera» picked: the shell's place becomes `controls`. */
  openControls: []
  /** «Controller e tastiera» left: the shell's place is Settings again, on `page` when one was
   * picked (the SideNav: Settings mounts again, so it opens there), else on the phone's list. */
  leaveControls: [page: string | null]
  /** «Tutti i salvataggi»: a game's row opens its details, E03's «Apri la Libreria» the library. */
  openDetails: [LibraryGame]
  openLibrary: []
  /** The editor or page this section was opened for from another (`editRow`) is closed: the
   * shell goes back to where it came from (#144: C01's «Controlli touch» back to Controls). */
  leave: []
}>()
const { t, te } = useI18n()
const texts = useDsTexts()
const cloudLine = useCloudNavLine()

const LAYOUT_CYCLE: SettingKey = 'screens.cycle'
const LAYOUT_CUSTOM: SettingKey = 'screens.custom'
const schema = ref<SettingsSchema | null>(null)
const page = ref(props.inControls ? PAD : (props.startPage ?? OVERVIEW))
const intro = computed(() => INTROS.get(page.value))
/** «Altrove»: where this page's moved settings are now (a11-008, a11-048). */
const elsewhere = computed(() => ELSEWHERE.get(page.value))
const gameFocus = props.game
const onlyChanged = ref(false)
// The search's words: on the computer the top bar's field (settingsSearch.ts, a11-033), on the
// phone the field over the list; emptied when Settings opens and when it closes.
const query = toRef(settingsSearch, 'query')
query.value = ''
onBeforeUnmount(() => (query.value = ''))
const searching = computed(() => query.value.trim() !== '')

const byKey = computed(() => new Map((schema.value?.entries ?? []).map(e => [e.key, e])))
const pageEntries = computed(() => (schema.value ? shownOn(schema.value, page.value) : []))

const scopeBar = useSettingsScope(pageEntries, gameFocus)
const { effective, scope, levelName } = scopeBar
const store = useSettingsValues(schema, byKey, scope, useErrorSink())
const { values } = store

const sections = computed(() => {
  const s = schema.value
  if (!s) return []
  const words = (e: SettingEntry) =>
    `${t(msg.name(e.key))} ${t(msg.desc(e.key))} ${keyWords(
      e.key,
      k => te(k),
      k => t(k),
    )} ${e.key} ${e.synonyms.join(' ')}`
  if (searching.value) return searchSections(s, query.value, values, byKey.value, words)
  const onlyAt = onlyChanged.value ? effective.value : null
  const console = 'console' in scope.value ? scope.value.console : null
  const own = pageSections(s, page.value, values, byKey.value, onlyAt).filter(
    sec =>
      !onFoldersPage(sec) && !drawnByPage(sec.page, sec.id) && !aboutOtherConsoles(sec, console),
  )
  return withScreenBlock(own, console)
})
/** «Cartelle dei giochi»'s block of rows («Ricerca», #471). */
const folderSections = computed(() =>
  schema.value
    ? pageSections(schema.value, 'library', values, byKey.value, null).filter(onFoldersPage)
    : [],
)
/** «Avanzate» (T14, a folded group's row) open: its page lists its pages (a11-103, a11-104). */
const folded = computed(() => foldedRow(groups.value, page.value))
/** The folded row the page opens from: lit in the column, and where Back leads (a11-104). */
const parent = computed(() => foldedParent(groups.value, page.value))
/** A page of rows from the schema (not «Impostazioni più usate», «Controller e tastiera»,
 * «Spazio» or «Avanzate»). */
const schemaPage = computed(
  () =>
    page.value !== OVERVIEW &&
    page.value !== PAD &&
    page.value !== SPACE &&
    // Cloud's page and the pages under Salvataggi and Cloud are #497's, writing their own rows.
    page.value !== CLOUD_PAGE &&
    !subpage.value &&
    !folded.value,
)

// ---- The search's results: a row drawn on no page is its own, changed there (drawnOnPage.ts)
const keyboardKeys = useKeyboardKeys()
const inline = (e: SettingEntry) =>
  !drawnOnPage(e, {
    pad: uiMode.pad !== null,
    keyboard: keyboardKeys.value,
    signedIn: signInState(cloud.status, cloud.statusChecked) === 'in',
  })
/** What the results need to draw those rows, at the level edited. */
const resultRows = computed(
  () =>
    schema.value && {
      inline,
      schema: schema.value,
      level: effective.value,
      levelName,
      scoped: scopeBar.scoped.value,
      console: 'console' in scope.value ? scope.value.console : null,
    },
)

// ---- The categories
const changedOn = (p: string): number => {
  const s = schema.value
  if (!s) return 0
  const row = foldedRow(groups.value, p)
  if (row) return (row.pages ?? []).reduce((n, c) => n + changedOn(c.id), 0)
  return changedCount(s, p, values[p], effective.value)
}
function pageLabel(p: NavPage): string {
  if (p.id === OVERVIEW) return t('settingsUi.overview.name')
  if (p.id === SPACE) return t('storage.page.title')
  // A folded group's row («Avanzate») is named by its group.
  if (p.pages) return t(msg.group(p.id))
  return t(msg.page(p.id))
}
const groups = computed(() => (schema.value ? navGroups(schema.value) : []))
// TV as the desk: Cloud and «Impostazioni più usate» on top, opened there (package a11-003).
const sideGroups = computed<SideNavGroup[]>(() =>
  groups.value.map(g => ({
    id: g.id ?? OVERVIEW,
    label: g.id ? t(msg.group(g.id)) : undefined,
    items: g.pages.map(p => ({
      id: p.id,
      label: pageLabel(p),
      sub: p.soon ? texts.value.bindSoon : p.id === CLOUD_PAGE ? cloudLine.value : undefined,
      count: changedOn(p.id) || undefined,
    })),
  })),
)

// ---- Layout: one column on the phone, upright and on its side
const layout = useDeviceLayout()
const oneColumn = computed(() => layout.touchDensity.value && !uiMode.tv)
/** The page's help line on the keyboard and the controller: only with one of them there (#131). */
const navHint = computed(() =>
  showNavKeys(layout.touchDensity.value, keyboardSeen.value, uiMode.pad !== null),
)
const listOpen = ref(!props.inControls && !props.startPage)
/** The phone's search has its own screen (a11-221): opened by its field over the list, closed by
 * its way back. */
const searchOpen = ref(false)
const searchScreen = computed(() => oneColumn.value && (searchOpen.value || searching.value))
const pane = computed(() => settingsPane(oneColumn.value, listOpen.value, searchScreen.value))
useInnerPage(() => (searchScreen.value ? { title: '', back: closeSearch, own: true } : null))
function closeSearch() {
  searchOpen.value = false
  query.value = ''
  void nextTick(() => mainBox.value && focusInitial(mainBox.value))
}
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
async function openResult(key: SettingKey) {
  returnTo.value = { query: query.value, key, from: page.value }
  forgetResults()
  searchOpen.value = false
  if (await lightRow(key)) return
  if (!subpage.value && pageColumn.value) focusInitial(pageColumn.value)
}
function backToResults(): boolean {
  if (!returnTo.value || searching.value) return false
  const { query: q, key, from } = returnTo.value
  returnTo.value = null
  stopWaiting?.()
  dropSubpage()
  aside.value = null
  lit.value = null
  findRow.value = null
  // The page the search ran over, and the shell's place with it.
  page.value = from
  if (from === PAD && !props.inControls) emit('openControls')
  else if (from !== PAD && props.inControls) emit('leaveControls', null)
  listOpen.value = true
  // The phone's search screen is open again: emptying its field leaves it open.
  searchOpen.value = true
  query.value = q
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-result-key="${key}"]`)?.focus())
  return true
}
const titleId = useId()
const footId = useId()
provide(STORAGE_FOOT, footId)

/** The page's title and lead: the search's, «Impostazioni più usate»'s or the schema page's. */
const pageTitle = computed(() =>
  searching.value
    ? t('settingsUi.resultsTitle', { query: query.value.trim() })
    : page.value === OVERVIEW
      ? t('settingsUi.overview.name')
      : folded.value
        ? t(msg.group(page.value))
        : t(msg.page(page.value)),
)
const pageLead = computed(() =>
  searching.value
    ? undefined
    : page.value === OVERVIEW
      ? t('settingsUi.overview.lead')
      : schemaPage.value
        ? t(msg.summary(page.value))
        : undefined,
)
/** «Lento e Veloce (scorciatoie)»: `speed.slow` drawn with `speed.ffval` on one range row
 * (SpeedRangeRow), where both are in the block and neither is locked at the level edited. */
const ranged = (sec: ShownSection) =>
  rangedSpeeds(sec, e => {
    const s = schema.value
    const console = 'console' in scope.value ? scope.value.console : null
    return !s || lockReason(e, s, effective.value, console) !== null
  })
/** The row the cycle's editor goes under: «Disposizione libera», else (filtered out, «Mostra
 * solo le modificate») the opening layout's own. */
const cycleEditorAfter = (sec: ShownSection) =>
  sec.entries.some(x => x.key === LAYOUT_CUSTOM) ? LAYOUT_CUSTOM : LAYOUT_CYCLE
/** A custom layout (`screens.custom`) is saved at the level edited. */
const hasCustomLayout = computed(() => {
  const e = byKey.value.get(LAYOUT_CUSTOM)
  return !!e && chosenList(rowValue(e, values[e.page]?.[e.key])).length > 0
})
/** «Schermi e immagine»'s «Preset» (the quick menu's, screenPicks.ts): at the level edited, each
 * card setting size, smoothing and effect together; a card that would change a locked setting
 * says why. Shown before the effect's block, not in a search. */
const SCREENS = 'screens'
const PRESETS_BEFORE = 'effect'
const screenCards = computed(() => {
  const s = schema.value
  if (!s || page.value !== SCREENS) return null
  const console = 'console' in scope.value ? scope.value.console : null
  const entry = (k: SettingKey) => byKey.value.get(k)
  return screenPicks({
    value: k => {
      const e = entry(k)
      return e ? rowValue(e, values[e.page]?.[k]) : null
    },
    locked: k => {
      const e = entry(k)
      return e ? lockReason(e, s, effective.value, console) : 'settingsUi.lockedConsole'
    },
  })
})
// «Solo le modificate» shows the changed rows only (a11-027): no Preset block.
const picks = computed(() => (searching.value || onlyChanged.value ? null : screenCards.value))
/** «Hai regolato a mano…» under «Preset» (screenPicks.ts `setByHand`). */
const byHand = computed(
  () =>
    !!picks.value &&
    setByHand(picks.value, k => values[byKey.value.get(k)?.page ?? '']?.[k]?.source),
)
/** «Anteprima» beside «Schermi e immagine», on the computer only (a11-010; the phone's and TV's
 * frames draw none). */
const previewBeside = computed(
  () => page.value === SCREENS && !uiMode.tv && !layout.touchDensity.value,
)
const preview = computed(() => {
  const s = schema.value
  if (!s || !previewBeside.value || !screenCards.value) return null
  const console = 'console' in scope.value ? scope.value.console : null
  const fx = byKey.value.get('fx.fxpick')
  const locked = fx && lockReason(fx, s, effective.value, console)
  return screensPreview({
    value: k => {
      const e = byKey.value.get(k)
      return e ? rowValue(e, values[e.page]?.[k]) : null
    },
    picks: screenCards.value,
    compat: locked === 'qm.noNative' || locked === 'settingsUi.lockedNeedsNative',
    level: effective.value,
    console,
    game: scopeBar.game.value?.title ?? null,
  })
})
async function applyPick(id: ScreenPickId) {
  const value = (k: SettingKey) => {
    const e = byKey.value.get(k)
    return e ? rowValue(e, values[e.page]?.[k]) : null
  }
  for (const [k, v] of pickChanges(id, value)) await store.set(k, v)
}
// ---- The pages under Salvataggi and Cloud (#497), in the page's place ----

const CLOUD_SUBPAGES: Record<CloudPage, Component> = {
  games: CloudGamesPage,
  sync: CloudSyncPage,
  devices: CloudDevicesPage,
  activity: CloudActivityPage,
}
const subpage = ref<Subpage | null>(props.sub ? ROUTE_SUBPAGES[props.sub] : null)
const cloudSubpage = computed(() =>
  subpage.value && isCloudPage(subpage.value) ? CLOUD_SUBPAGES[subpage.value] : null,
)
/** The game an arriving import is for (a game's details' «Importa…»); none once it closes. */
const saveGame = ref<GameId | null>(props.sub === 'importSave' ? (props.saveGame ?? null) : null)
/** Opened for another screen's button: its B goes back there (`leave`), as SavesView did. */
let subArrived = subpage.value !== null && !props.subReturned
/** «Importa» from «Tutti i salvataggi»: B comes back to it. */
let subUnder: Subpage | null = null
/** The row that opened the subpage and where the page was scrolled: both come back on close. */
let subRow: Element | null = null
let subScroll = 0
const scrollBox = () => (oneColumn.value ? mainBox.value : pageColumn.value)
function openSubpage(s: Subpage) {
  if (subpage.value) subUnder = subpage.value
  else {
    subRow = document.activeElement
    subScroll = scrollBox()?.scrollTop ?? 0
  }
  scrollBox()?.scrollTo({ top: 0 })
  subpage.value = s
}
async function closeSubpage() {
  if (subpage.value && returnTo.value?.over === subpage.value && backToResults()) return
  saveGame.value = null
  if (subUnder) {
    subpage.value = subUnder
    subUnder = null
    return
  }
  subpage.value = null
  if (subArrived) {
    subArrived = false
    emit('leave')
    return
  }
  await nextTick()
  const box = scrollBox()
  if (box) box.scrollTop = subScroll
  if (subRow instanceof HTMLElement && subRow.isConnected) subRow.focus({ preventScroll: true })
  else if (pageColumn.value) focusInitial(pageColumn.value)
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
    if (page.value !== local.page || pane.value === SettingsPane.List) pickPage(local.page)
    if (!opens(local.sub)) return
    void nextTick(() => {
      openSubpage(local.sub)
      subRow = row
    })
  })

/** The line of a page with one level (settingsPage's `pageNote`). */
const noteKey = computed(() =>
  schema.value ? pageNote(schema.value, page.value, pageEntries.value) : undefined,
)
/** A block's title: the results' is their page's name. */
const blockTitle = (sec: ShownSection) =>
  sec.id === RESULTS ? t(msg.page(sec.page)) : t(msg.section(sec.page, sec.id))
/** The page's own block (the catalogue's `untitled`): its title is kept for screen readers only
 * (r11 «Audio», «Velocità di gioco», «Accessibilità», «Informazioni»). */
/** «Cartelle dei giochi» (#471, the folders' summary row): «Solo su questo computer» beside its
 * title, as on its page; the phone's frame draws none. */
const blockAside = (sec: ShownSection) =>
  !oneColumn.value && schema.value && sec.entries.some(e => e.kind.type === 'folders')
    ? t(`settingsUi.onlyHere.${schema.value.device}`)
    : undefined
const ownBlock = (sec: ShownSection) =>
  !!schema.value?.sections.find(s => s.page === sec.page && s.id === sec.id)?.untitled

/** A page the user picks (the SideNav, the overview, the phone's list): Back no longer leads to
 * the search's results a setting was opened from. */
function pickPage(p: string) {
  returnTo.value = null
  forgetResults()
  pick(p)
}
function pick(p: string) {
  stopWaiting?.()
  findRow.value = null
  page.value = p
  dropSubpage()
  query.value = ''
  onlyChanged.value = false
  listOpen.value = false
  lit.value = null
  aside.value = null
  if (p === PAD && !props.inControls) emit('openControls')
  else if (p !== PAD && props.inControls) emit('leaveControls', p)
  void nextTick(() => (oneColumn.value ? mainBox.value : pageColumn.value)?.scrollTo({ top: 0 }))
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
  if (p === SPACE) return choose('saves.space')
  pickPage(p)
  void nextTick(() => pageColumn.value && focusInitial(pageColumn.value))
}
/** The phone's way back from a page: to the search's results when the page was opened from them
 * (a13-001, useSearch.ts `reopenResults`), else to the list. */
function backFromPage() {
  if (backToResults() || reopenResults()) return
  const up = parent.value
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
  if (props.inControls) emit('leaveControls', null)
  void nextTick(() => {
    if (mainBox.value) mainBox.value.scrollTop = listScroll
    const row = root.value?.querySelector<HTMLElement>('[data-slot="ed-item"][aria-current="page"]')
    if (!row) return
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'nearest' })
  })
}
/** The current category in the SideNav (TV's B from the page, «Spazio» closed on the desk). */
function focusCategory() {
  root.value?.querySelector<HTMLElement>('[data-slot="ed-sidenav__item"][aria-current]')?.focus()
}
/** A recent change opens its page, at the level it was made when the page has it. */
function openRecent(r: SettingRecent) {
  const e = byKey.value.get(r.key)
  if (!e) return
  pickPage(e.page)
  scopeBar.goTo(r.level, r.console)
}

// The shell's place moved to or from «Controller e tastiera» (a jump, the phone bar's back).
// A new arrival (a jump to C02…) mounts its page again, to read it; a plain pick mounts it once.
const controlsVisit = ref(0)
watch(
  () => props.controlsArrival,
  a => {
    if (!a) return
    controlsVisit.value++
    // A jump from a result of this mount: the search is left behind.
    returnTo.value = null
    findRow.value = null
    query.value = ''
  },
)
watch(
  () => props.inControls,
  on => {
    if (on) {
      if (page.value !== PAD) pick(PAD)
    } else if (page.value === PAD) {
      if (oneColumn.value) showList()
      else pick(OVERVIEW)
    } else return
    if (props.controlsArrival) return
    // The shell moved and kept this mount: a focus gone with the part left goes to its category.
    void nextTick(() => {
      if (document.activeElement !== document.body || !root.value) return
      if (oneColumn.value) focusInitial(root.value)
      else focusCategory()
    })
  },
)

const root = ref<HTMLElement | null>(null)
const pageColumn = ref<HTMLElement | null>(null)
/** The phone's one scrolling column (the list, then a page); the desk's page column scrolls alone. */
const mainBox = ref<HTMLElement | null>(null)
const scopeRef = ref<InstanceType<typeof SettingsScope> | null>(null)

/** Into the page from its category: at its first row that takes the focus (a hosted page with no
 * setting rows, at its first control): never the shell's search above, never a row far down the
 * page because the category sits low. */
function enterPage(): boolean {
  const column = pageColumn.value
  if (!column) return false
  // The page's first row: a setting's, or one the page draws itself (`data-page-row`, Salvataggi's
  // «Tutti i salvataggi»), past the ScopeBar.
  const rows = '[data-setting-key], [data-page-row]'
  for (const row of column.querySelectorAll<HTMLElement>(rows)) {
    focusInitial(row)
    if (row.contains(document.activeElement)) return true
  }
  focusInitial(column)
  return column.contains(document.activeElement)
}

/** TV: ◀ ▶ on a switch or a short list change it in place, as on the TV's rows before (#30). */
function own(action: string): boolean {
  // From a category: ▶ enters the page shown; Start («Vai alla pagina», a11-003) the focused
  // category's page.
  const active = document.activeElement
  if (active instanceof HTMLElement && active.closest('[data-slot="ed-sidenav"]')) {
    if (action === 'right') return enterPage()
    if (action === 'start') {
      active.click()
      void nextTick(enterPage)
      return true
    }
  }
  // ↓ in the page never lands in the SideNav: from a row in a box of its own (the presets' cards)
  // the nearest below could be one of its categories; at the page's end it stays there. The rest
  // of Settings stays in reach (a page's foot moved out of the column, «Elimina N» of «Spazio» on
  // the phone). A grid moving its own focus (Licenze, Novità) and an element owning ↓ keep the step.
  if (
    action === 'down' &&
    active instanceof HTMLElement &&
    pageColumn.value?.contains(active) &&
    root.value &&
    !active.closest('[data-nav-grid]') &&
    !ownsArrow(active, 'down')
  ) {
    focusToward(active, 'down', root.value, root.value.querySelector('[data-slot="ed-sidenav"]'))
    return true
  }
  if (!uiMode.tv || (action !== 'left' && action !== 'right')) return false
  // The range of Lento and Veloce steps its own knobs.
  if (active instanceof Element && active.closest('[data-slot="ed-speed"]')) return false
  // Only this section's own rows: a hosted page («Controller e tastiera», «Spazio») writes its rows
  // itself, at its own level.
  if (!(searching.value || schemaPage.value || page.value === OVERVIEW)) return false
  const el = document.activeElement?.closest<HTMLElement>('[data-setting-key]')
  const e = el ? byKey.value.get(el.dataset.settingKey as SettingKey) : undefined
  const s = schema.value
  if (!e || !s) return false
  const console = 'console' in scope.value ? scope.value.console : null
  if (lockReason(e, s, effective.value, console) || notYetWired(e)) return false
  const next = tvStep(e, rowValue(e, values[e.page]?.[e.key]), action === 'left' ? -1 : 1, console)
  if (next === null) return false
  void store.set(e.key, next)
  return true
}
useNavSection(root, {
  level: dir => scopeRef.value?.step(dir) ?? false,
  own,
  back: () => {
    // A page opened from a search result: back to the results.
    if (backToResults()) return
    // The phone's search closes; on a page it goes back to the list; anywhere else the shell's.
    if (pane.value === SettingsPane.Search) return closeSearch()
    if (pane.value === SettingsPane.Page) return backFromPage()
    // The desk on a page of «Avanzate»: back to «Avanzate», as its way back (a11-104).
    if (!uiMode.tv && parent.value && !searching.value) {
      backFromPage()
      return
    }
    // TV, from the page: back to its category.
    const active = document.activeElement
    if (uiMode.tv && active && pageColumn.value?.contains(active)) return focusCategory()
    return false
  },
})

// `screens.custom` (C09): the screens editor over the whole window, at the page's scope;
// `touch.tedit` (C06): the touch controls editor for the page's console. With no console the
// editor has layouts for (at «Tutti i giochi»), the console is chosen first (Trello #111,
// layoutEditors.ts). Closed, the focus goes back to the row's button.
const editing = ref<EditorTarget | null>(null)
const choosing = ref<LayoutEditor | null>(null)
let editOpener: HTMLElement | null = null
function editScreens(key: SettingKey = 'screens.custom') {
  editOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const editor = editorOf(key)
  const target = directTarget(editor, scope.value)
  if (target) editing.value = target
  else choosing.value = editor
}
function chooseConsole(console: ConsoleId) {
  const editor = choosing.value
  choosing.value = null
  if (editor) editing.value = chosenTarget(editor, console)
}
function closeEditor() {
  editing.value = null
  choosing.value = null
  if (leaveOnClose()) return
  void nextTick(() => editOpener?.focus())
}

// `about.lic` (Trello #44): the licences page in the page's place; `about.news` (#209): the
// «Novità» page; `library.folders` (#471): «Cartelle dei giochi»; closed, the focus goes back
// to the row's button. `saves.space` (#29) opens the «Spazio» category. Another row's `choose` is
// the background image's picker.
type AsidePage = 'licences' | 'news' | 'folders'
const ASIDE_ROWS: Partial<Record<SettingKey, AsidePage>> = {
  'about.lic': 'licences',
  'about.news': 'news',
  'library.folders': 'folders',
}
const aside = ref<AsidePage | null>(null)
/** The row that opened it: its button is drawn again with the page, so it is found by its key. */
let asideRow: SettingKey | null = null
function choose(key: SettingKey) {
  if (key === 'saves.space') {
    pick(SPACE)
    // The row that opened it is gone with its page, and «Spazio»'s own controls arrive with its
    // data: on the desk and in TV the focus goes to its category (where B from it leads too); on
    // the phone to its first control, the way back on top, which StoragePage draws once its
    // useDeviceLayout has read the (cached) schema after its mount.
    if (!oneColumn.value) void nextTick(focusCategory)
    else
      void loadSchema()
        .then(() => nextTick())
        .then(() => pageColumn.value && focusInitial(pageColumn.value))
    return
  }
  const to = ASIDE_ROWS[key]
  if (!to) return store.chooseBackground()
  asideRow = key
  aside.value = to
}
function closeAside() {
  if (returnTo.value?.over === 'folders' && aside.value === 'folders' && backToResults()) return
  aside.value = null
  if (leaveOnClose()) return
  void nextTick(() =>
    root.value?.querySelector<HTMLElement>(`[data-setting-key="${asideRow}"] button`)?.focus(),
  )
}
/** «Spazio» closed (B at its root): back to its category, or to where it was opened from. */
function closeSpace() {
  if (leaveOnClose()) return
  if (oneColumn.value) showList()
  else focusCategory()
}

// Opened for another section's button (`editRow`: C01's «Controlli touch», E13's «Gestisci lo
// spazio»), the editor or page goes back there when closed, once (#144); opened from this
// section's own row it stays here.
let openedFromElsewhere = false
function leaveOnClose(): boolean {
  if (!openedFromElsewhere) return false
  openedFromElsewhere = false
  emit('leave')
  return true
}

// X01: the row the search opened this section for, ringed (SettingRow `highlighted`) and focused,
// on its page; the ring goes when the focus leaves the row.
const lit = ref<SettingKey | null>(null)
provide(LIT_ROW, lit)
/** The row «Controller e tastiera» is opened for (its `find`). */
const findRow = ref<SettingKey | null>(null)
/** Gives up `whenDrawn`'s wait. */
let stopWaiting: (() => void) | null = null
onBeforeUnmount(() => stopWaiting?.())
/** The element once it is drawn («Controller e tastiera»'s rows and «Cosa sincronizzare»'s come
 * after their own reads); null when another page is picked first. */
function whenDrawn(selector: string): Promise<HTMLElement | null> {
  stopWaiting?.()
  return new Promise(resolve => {
    const box = root.value
    if (!box) return resolve(null)
    const done = (el: HTMLElement | null) => {
      seen.disconnect()
      stopWaiting = null
      resolve(el)
    }
    const seen = new MutationObserver(() => {
      const el = box.querySelector<HTMLElement>(selector)
      if (el) done(el)
    })
    stopWaiting = () => done(null)
    seen.observe(box, { subtree: true, childList: true, attributeFilter: ['data-setting-key'] })
    const now = box.querySelector<HTMLElement>(selector)
    if (now) done(now)
  })
}
/** A setting's row: its own, or a row that draws it with another (the speed range,
 * `data-setting-keys`). */
const rowOf = (key: SettingKey) => `[data-setting-key="${key}"], [data-setting-keys~="${key}"]`
const litRow = props.row ?? null
const editRow = props.editRow ?? false
/** False when the row is not drawn here yet, or not here at all (a computer's row on the phone):
 * the page's first focus then. `arrived`: the place is set already (`arriveAt`). */
async function lightRow(key: SettingKey | null, arrived = false): Promise<boolean> {
  const e = key ? byKey.value.get(key) : undefined
  if (!e || !schema.value) return false
  if (!arrived) {
    pick(e.page)
    if (e.page === CLOUD_PAGE) await nextTick()
    placeUnder(e, schema.value)
  }
  if (e.page === PAD) findRow.value = e.key
  const ringWhenDrawn = () => void whenDrawn(rowOf(e.key)).then(el => el && ring(e.key, el))
  if (e.page === CLOUD_PAGE) {
    if (subpage.value) ringWhenDrawn()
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
    if (sub && opens(sub)) {
      subpage.value = sub
      openedOver(sub)
    }
  } else if (s.sections.some(x => onFoldersPage(x) && x.keys.includes(e.key))) {
    asideRow = 'library.folders'
    aside.value = 'folders'
    openedOver('folders')
  }
}
/** Another screen's jump (`row`, with `editRow` its page opened), set before Settings first draws:
 * the section's slide brings in the target itself, never the phone's list first, and no page of
 * Settings slides in after it. `opensPage`: the row's page («Spazio», «Novità»…) is the target. */
function arriveAt(s: SettingsSchema, key: SettingKey, opensPage: boolean) {
  const e = s.entries.find(x => x.key === key)
  if (!e) return
  page.value = opensPage && key === 'saves.space' ? SPACE : e.page
  listOpen.value = false
  if (page.value === PAD && !props.inControls) emit('openControls')
  const to = opensPage ? ASIDE_ROWS[key] : undefined
  if (to) {
    asideRow = key
    aside.value = to
  } else placeUnder(e, s)
}
function ring(key: SettingKey, el: HTMLElement) {
  lit.value = key
  // 48 under the bar (the column's scroll padding, `--d-page-scroll-t`), a11-202 / a11-203.
  el.scrollIntoView({ block: 'start' })
  const control = el.matches('button')
    ? el
    : el.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')
  if (control) control.focus({ preventScroll: true })
  else focusOwnRow(el)
}
/** A row with nothing to press («Prossimamente» alone) takes the focus itself, named by its title
 * and described by the rest of its text (the Badge, the description). */
function focusOwnRow(el: HTMLElement) {
  const ids = (sel: string) =>
    [...el.querySelectorAll(sel)]
      .map(n => n.id)
      .filter(Boolean)
      .join(' ')
  el.tabIndex = -1
  el.setAttribute('role', 'group')
  el.setAttribute('aria-labelledby', ids('[data-slot="ed-setting__title"]'))
  el.setAttribute(
    'aria-describedby',
    ids('[data-slot="ed-setting__text"] [id]:not([data-slot="ed-setting__title"])'),
  )
  el.focus({ preventScroll: true })
}
function unlight(e: FocusEvent) {
  if (!lit.value || !(e.target instanceof Element)) return
  const row = e.target.closest(rowOf(lit.value))
  if (row && !(e.relatedTarget instanceof Node && row.contains(e.relatedTarget))) lit.value = null
}

onMounted(async () => {
  const s = await loadSchema()
  const opensPage = !!litRow && editRow && (litRow === 'saves.space' || !!ASIDE_ROWS[litRow])
  if (litRow) arriveAt(s, litRow, opensPage)
  schema.value = s
  await scopeBar.findContextConsole()
  await store.loadAll()
  const lighted = !opensPage && (await lightRow(litRow, true))
  // E13's «Libera spazio» (#29) arrives as `saves.space` with `edit`: its page opens.
  if (litRow && editRow) {
    openedFromElsewhere = true
    if (litRow === 'saves.space' || ASIDE_ROWS[litRow]) choose(litRow)
    else editScreens(litRow)
  }
  await store.loadRecent()
  // An editor or page opened for the row (`editRow`) takes the focus itself. Back on a page (from
  // Saves or Cloud, or picked from «Controller e tastiera»), the desk's and TV's focus is on its
  // category, where it was: the ring follows the page shown, never the column's first item.
  if (!lighted && !(litRow && editRow))
    void nextTick(() => {
      if (props.startPage && !oneColumn.value) {
        if (!root.value?.contains(document.activeElement)) focusCategory()
      } else if (root.value) focusInitial(root.value, { unlessMoved: true })
    })
})
useSettingsChanged(EVERY_SETTING, store.onChanged)

// TV's keys' bar names only the keys that work on the page shown (none of the rows' on «Spazio»).
/** The focus is in the categories' column: the bar names choosing and the search there. */
const inNav = ref(false)
/** The focus is on the scope bar's console (its Select, in the level's name): A changes it. */
const atConsole = ref(false)
/** The focus is on a row X does not reset (the game folders): the bar does not name X there. */
const atNeverReset = ref(false)
/** The focus is on a setting's row (the search's results mix them with rows that open a page). */
const atRow = ref(false)
/** The focus is on a row whose value ◀ ▶ change in place (tvStep.ts `stepsInPlace`); elsewhere
 * (choice cards, a button, the scope bar) they only move, and the bar does not say «Cambia». */
const atStepped = ref(false)
/** The focus is on a button's row of C02, and whether that row is changed. */
const atBind = ref<{ changed: boolean }>()
/** The focus is on a row that opens its page: Start goes there. */
const atGo = ref(false)
function trackFocus(e: FocusEvent) {
  const el = e.target instanceof Element ? e.target : null
  inNav.value = !!el?.closest('[data-slot="ed-sidenav"]')
  atConsole.value = !!el?.closest('[data-slot="ed-scope__name"]')
  const bind = el?.closest('[data-slot="ed-bind"]')
  atBind.value = bind
    ? { changed: !!bind.querySelector('[data-slot="ed-setting__mark"]') }
    : undefined
  atGo.value = !!el
    ?.closest('[data-slot="ed-setting"]')
    ?.querySelector('[data-slot="ed-setting__go"]')
  const key = el?.closest<HTMLElement>('[data-setting-key]')?.dataset.settingKey
  atRow.value = !!key
  const entry = schema.value?.entries.find(e => e.key === key)
  atNeverReset.value = !!entry && neverReset(entry)
  atStepped.value = !!entry && stepsInPlace(entry)
}
watchEffect(() => {
  const rowsPage =
    (!aside.value || aside.value === 'folders') &&
    (searching.value ? atRow.value : schemaPage.value)
  const overview = !aside.value && !searching.value && page.value === OVERVIEW
  tvSettingsKeys.value = {
    inNav: inNav.value,
    atConsole: atConsole.value,
    atBind: atBind.value,
    go: atGo.value,
    allSaves: subpage.value === 'allSaves' && !searching.value,
    change: (rowsPage || overview) && atStepped.value,
    // «Impostazioni più usate»: its recent changes at «Tutti i giochi» are full rows, reset with X.
    reset:
      !atNeverReset.value &&
      (rowsPage || (overview && store.recent.value.some(r => r.level === 'global'))),
    levels:
      (rowsPage && !searching.value && scopeBar.scoped.value && scopeBar.levels.value.length > 1) ||
      // C02's own scope bar (a09-016 «L2 R2 Livello»).
      (page.value === PAD && !searching.value && remapSteps.value),
  }
})
</script>

<template>
  <div
    v-if="schema"
    ref="root"
    class="flex min-h-0 min-w-0 flex-1 flex-col"
    @focusout="unlight"
    @focusin="trackFocus"
  >
    <!-- Desk and TV: the categories beside the page, each column scrolling by itself (r11
         «Impostazioni» -d, -t). The phone: one column, the list or a page, scrolling as one. -->
    <!-- Desk: `ed-page--wide`, the categories and the page capped at 1152 together (bundle.css
         1153-1154), centred in a wider window (Ridisegno 25g, the owner's choice); TV takes the
         whole width (1156), its top 40 (1420, `--d-shell-top`). -->
    <main
      ref="mainBox"
      :aria-labelledby="oneColumn ? undefined : titleId"
      :class="
        oneColumn
          ? 'flex min-h-0 flex-1 flex-col overflow-y-auto scroll-pt-(--d-page-scroll-t) scroll-pb-(--d-page-scroll-b) px-(--d-page-x) pt-(--d-page-top) pb-(--d-page-bottom)'
          : 'flex min-h-0 flex-1 overflow-hidden px-(--d-page-x) pt-(--d-shell-top)'
      "
    >
      <div
        :class="
          oneColumn
            ? 'relative flex shrink-0 flex-col gap-(--d-block-gap) overflow-x-clip *:shrink-0'
            : 'mx-auto grid h-full min-h-0 w-full max-w-6xl grid-cols-sidenav gap-6 tv:max-w-none tv:grid-cols-sidenav-tv tv:gap-sidenav-gap-tv'
        "
      >
        <SideNav
          v-if="!oneColumn"
          :groups="sideGroups"
          :current="searching ? null : (parent?.id ?? page)"
          :label="t('settingsUi.categories')"
          @pick="pickPage"
        >
          <h1 v-if="uiMode.tv" :id="titleId" class="sr-only">{{ t('settingsUi.title') }}</h1>
          <!-- The computer's search is the top bar's field (a11-033, settingsSearch.ts). -->
          <h1
            v-else
            :id="titleId"
            class="m-0 text-(length:--d-title-fs) leading-(--d-title-lh) font-semibold tracking-title"
          >
            {{ t('settingsUi.title') }}
          </h1>
        </SideNav>
        <!-- The phone's search, over the list and over its results: one field, so typing the first
           letter (the list becomes the results) keeps the focus and the keyboard. -->
        <!-- Its own screen once pressed or typed in (a11-221): the way back beside the field. -->
        <div v-if="oneColumn && listShown(pane)" class="flex items-center gap-3">
          <AppBarBack v-if="searchScreen" :label="t('ds.appbar.back')" @back="closeSearch" />
          <Input
            v-model="query"
            class="min-w-0 flex-1"
            :type="InputType.Search"
            :placeholder="t('settingsUi.searchPlaceholder')"
            :aria-label="t('settingsUi.searchPlaceholder')"
            @click="searchOpen = true"
          />
        </div>
        <!-- The phone: a page comes in over the list and goes back the same way (package DS.md
             «Motion», shell/pageMotion.ts `innerSlide`); Spazio, Licenze, Novità and Cartelle
             over their page too. The page column takes no `relative`: leaving, it is the
             `absolute` element of `ed-page-pop-leave`, placed in the container above, which is
             also where the inner pages' leaving one is placed. -->
        <Transition v-bind="innerSlide(oneColumn, pane !== SettingsPane.List)">
          <SettingsList
            v-if="pane === SettingsPane.List"
            :groups="groups"
            :page="page"
            :label="pageLabel"
            :changed-on="changedOn"
            :cloud-line="cloudLine"
            @pick="pickFromList"
          />
          <div v-else-if="pane === SettingsPane.Search" class="flex flex-col gap-(--d-block-gap)">
            <SettingsResults
              v-if="searching && resultRows"
              v-bind="resultRows"
              :sections="sections"
              :values="values"
              :query="query"
              @open="openResult"
              @set="store.set"
              @reset="store.reset"
            />
            <Text v-else :tone="TextTone.Muted">{{ t('settingsUi.searchLead') }}</Text>
          </div>
          <div
            v-else
            ref="pageColumn"
            :class="
              oneColumn
                ? 'flex flex-col gap-(--d-block-gap)'
                : 'flex h-full min-h-0 min-w-0 flex-col overflow-y-auto scroll-pt-(--d-page-scroll-t) scroll-pb-(--d-page-scroll-b) pb-(--d-page-bottom)'
            "
          >
            <Transition
              v-bind="
                innerSlide(oneColumn, (page === SPACE || aside !== null || !!subpage) && !searching)
              "
            >
              <StoragePage v-if="page === SPACE && !searching" @close="closeSpace" />
              <ControlsView
                v-else-if="page === PAD && !searching"
                :key="controlsVisit"
                :arrival="controlsArrival ?? null"
                :settings-back="oneColumn"
                :find="findRow"
                :returns="!!returnTo"
                @results="backToResults"
                @leave="backToResults() || emit('leaveControls', null)"
              />
              <LicencesPage v-else-if="aside === 'licences'" @close="closeAside" />
              <NewsPage v-else-if="aside === 'news'" @close="closeAside" />
              <FoldersPage v-else-if="aside === 'folders'" @close="closeAside">
                <LabelledBlock v-for="sec in folderSections" :key="sec.id" :title="blockTitle(sec)">
                  <List>
                    <SettingRowView
                      v-for="e in sec.entries"
                      :key="e.key"
                      :entry="e"
                      :row="values[sec.page]?.[e.key]"
                      :schema="schema"
                      :level="effective"
                      :level-name="levelName"
                      :scoped="scopeBar.scoped.value"
                      :console="null"
                      :highlighted="lit === e.key"
                      @set="v => store.set(e.key, v)"
                      @reset="store.reset(e.key)"
                    />
                  </List>
                </LabelledBlock>
              </FoldersPage>
              <SectionPage
                v-else
                v-show="!subpage || searching"
                as="div"
                grow
                :title="pageTitle"
                :lead="pageLead"
                :back="(oneColumn || !!parent) && !searching"
                :own-title="searching"
                @back="backFromPage"
              >
                <SettingsResults
                  v-if="searching && resultRows"
                  v-bind="resultRows"
                  :sections="sections"
                  :values="values"
                  :query="query"
                  @open="openResult"
                  @set="store.set"
                  @reset="store.reset"
                />
                <SettingsOverview
                  v-else-if="page === OVERVIEW"
                  :schema="schema"
                  :values="values"
                  :recent="store.recent.value"
                  :level-name="levelName"
                  @pick="pickPage"
                  @open-recent="openRecent"
                  @open-video="pickInPage('video')"
                  @set="store.set"
                  @reset="store.reset"
                />
                <!-- a10-000: the Cloud page is #497's (the status card, four rows, «Come funziona»);
                     its settings' rows are on «Cosa sincronizzare». -->
                <CloudSettingsPage
                  v-else-if="page === CLOUD_PAGE"
                  :shown="!subpage"
                  @open="openSubpage"
                />
                <!-- T14 «Avanzate»: a row per page, its summary under the name (a11-103, a11-104). -->
                <List v-else-if="folded">
                  <ListItem
                    v-for="p in folded.pages"
                    :key="p.id"
                    :data-settings-page="p.id"
                    :title="t(msg.page(p.id))"
                    :sub="p.soon ? undefined : t(msg.summary(p.id))"
                    :trail="ListItemTrail.Page"
                    @click="pickInPage(p.id)"
                  >
                    <template v-if="p.soon" #trail>
                      <Badge>{{ texts.bindSoon }}</Badge>
                    </template>
                  </ListItem>
                </List>
                <template v-else>
                  <component
                    :is="previewBeside ? ScreensPreview : 'div'"
                    :class="!previewBeside && 'contents'"
                    v-bind="previewBeside ? { preview } : {}"
                  >
                    <SettingsScope
                      ref="scopeRef"
                      v-model:only-changed="onlyChanged"
                      :scope-bar="scopeBar"
                      :level-notes="oneColumn"
                      :filter="!NO_FILTER.has(page)"
                      :page-note="noteKey ? t(noteKey) : undefined"
                    />
                    <!-- r11 «BIOS e firmware»: the page's explanation, under the level. -->
                    <Banner v-if="intro">{{ t(intro) }}</Banner>
                    <ElsewhereBlock v-if="elsewhere?.top" :to="elsewhere" @pick="pickInPage" />
                    <!-- a11-037: «Tutti i salvataggi» and «Importa un salvataggio…» first. -->
                    <SavesSettingsPage
                      v-if="page === SAVES_PAGE"
                      @open-all="openSubpage('allSaves')"
                      @open-import="openSubpage('importSave')"
                    />
                    <template v-for="sec in sections" :key="`${sec.page}.${sec.id}`">
                      <!-- «Schermi e immagine»: «Preset» before the effect, the quick menu's cards (a11-010). -->
                      <LabelledBlock
                        v-if="sec.page === SCREENS && sec.id === PRESETS_BEFORE && picks"
                        :title="t('qm.picks.label')"
                      >
                        <FieldNote v-if="byHand">{{ t('settingsUi.presetByHand') }}</FieldNote>
                        <ScreenPicks :picks="picks" no-title @pick="applyPick" />
                      </LabelledBlock>
                      <LabelledBlock
                        :title="blockTitle(sec)"
                        :aside="blockAside(sec)"
                        :hide-title="ownBlock(sec)"
                      >
                        <List>
                          <template v-for="e in sec.entries" :key="e.key">
                            <SpeedRangeRow
                              v-if="e.key === RANGE_FAST && ranged(sec)"
                              :slow="byKey.get(RANGE_SLOW)!"
                              :fast="e"
                              :slow-row="values[sec.page]?.[RANGE_SLOW]"
                              :fast-row="values[sec.page]?.[e.key]"
                              :level="effective"
                              :highlighted="lit === RANGE_SLOW || lit === RANGE_FAST"
                              @set="store.set"
                              @reset="store.reset"
                            />
                            <OpeningLayoutRow
                              v-else-if="e.key === LAYOUT_CYCLE"
                              :entry="e"
                              :row="values[sec.page]?.[e.key]"
                              :schema="schema"
                              :level="effective"
                              :level-name="levelName"
                              :scoped="scopeBar.scoped.value"
                              :console="'console' in scope ? scope.console : null"
                              :highlighted="lit === e.key"
                              :has-custom="hasCustomLayout"
                              @set="v => store.set(e.key, v)"
                              @reset="store.reset(e.key)"
                            />
                            <SettingRowView
                              v-else-if="!(e.key === RANGE_SLOW && ranged(sec))"
                              video-link
                              :entry="e"
                              :row="values[sec.page]?.[e.key]"
                              :image-row="
                                e.key === 'video.surround'
                                  ? values[sec.page]?.['video.surroundImg']
                                  : undefined
                              "
                              :schema="schema"
                              :level="effective"
                              :level-name="levelName"
                              :scoped="scopeBar.scoped.value"
                              :console="'console' in scope ? scope.console : null"
                              :highlighted="lit === e.key"
                              @set="v => store.set(e.key, v)"
                              @reset="store.reset(e.key)"
                              @open="pick(PAD)"
                              @open-cloud="pickPage(CLOUD_PAGE)"
                              @open-video="pickInPage('video')"
                              @choose="choose(e.key)"
                              @edit="editScreens(e.key)"
                            />
                            <!-- Which layouts L3 + R3 steps through, and their order: under
                                 «Disposizione libera» (not in the frames, kept). -->
                            <SettingRowView
                              v-if="
                                e.key === cycleEditorAfter(sec) &&
                                sec.entries.some(x => x.key === LAYOUT_CYCLE)
                              "
                              :entry="byKey.get(LAYOUT_CYCLE)!"
                              :row="values[sec.page]?.[LAYOUT_CYCLE]"
                              :schema="schema"
                              :level="effective"
                              :level-name="levelName"
                              :scoped="scopeBar.scoped.value"
                              :console="'console' in scope ? scope.console : null"
                              @set="v => store.set(LAYOUT_CYCLE, v)"
                              @reset="store.reset(LAYOUT_CYCLE)"
                            />
                          </template>
                        </List>
                      </LabelledBlock>
                    </template>

                    <ElsewhereBlock
                      v-if="elsewhere && !elsewhere.top"
                      :to="elsewhere"
                      @pick="pickInPage"
                    />
                    <EmptyState
                      v-if="onlyChanged && sections.length === 0"
                      :shape="EmptyStateShape.Compact"
                      :title="t('settingsUi.emptyOnly')"
                    />
                  </component>
                </template>
                <!-- The keys' help line, under «Impostazioni più usate» too (r11 «Impostazioni» -d). -->
                <FieldNote v-if="navHint">{{ t('settingsUi.hint') }}</FieldNote>
              </SectionPage>
            </Transition>
            <!-- #497's pages under Salvataggi and Cloud, in the page's place (their own head). The page
                 stays mounted under them, hidden, so closing one puts the focus back on its row; a
                 search hides the subpage without closing it. -->
            <Transition v-bind="innerSlide(oneColumn, true)">
              <AllSavesPage
                v-if="subpage === 'allSaves'"
                v-show="!searching"
                @close="closeSubpage"
                @open-details="g => emit('openDetails', g)"
                @open-library="emit('openLibrary')"
                @open-import="openSubpage('importSave')"
              />
              <ImportSavePage
                v-else-if="subpage === 'importSave'"
                v-show="!searching"
                :game="saveGame"
                @close="closeSubpage"
              />
              <component
                :is="cloudSubpage"
                v-else-if="cloudSubpage"
                v-show="!searching"
                @close="closeSubpage"
              />
            </Transition>
          </div>
        </Transition>
      </div>
    </main>
    <!-- The phone's fixed action bar of «Spazio»'s sub-pages, under the page and on the
         Navigation, full width (StorageDeleteBar). Empty elsewhere. -->
    <div :id="footId" />

    <TouchEditor
      v-if="editing?.editor === 'touch'"
      :console="editing.console"
      :live="false"
      @close="closeEditor"
    />
    <ScreenEditor
      v-else-if="editing"
      :console="editing.console"
      :scope="editing.scope"
      :status="null"
      @close="closeEditor"
    />
    <LayoutConsoleChooser
      v-if="choosing"
      :editor="choosing"
      @choose="chooseConsole"
      @cancel="closeEditor"
    />
  </div>
</template>
