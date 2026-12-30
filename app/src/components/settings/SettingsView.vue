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
// choice of rows settingsPage.ts's, the categories settingsNav.ts's (useSettingsCategories).
// This file wires the parts: where Settings is (useSettingsPlace), the moves between places
// (usePageMoves, useSubpages, useAsidePages, useLitRow, useResultsReturn, useLayoutEditing), the
// controller (useSettingsController, useTvKeys); a schema page's rows are SchemaPage.
// «Controller e tastiera» is this same mount (the shell keys it with Settings), so a search, its
// results and the way back to them go across it.
// Controller: the shell's nav scope; L2 / R2 change level (this section's `level`; L1 / R1 stay
// the shell's, TV's sections). In TV the first
// page opens on «Impostazioni più usate» too (a11-003), B from the page goes back to its category, and ◀ ▶ change
// a switch or a short list in place (the Kit's SettingRow steps the radios and resets on X).
import { computed, nextTick, onMounted, provide, ref, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { GameId, LibraryGame, SettingKey, SettingRecent, SettingsSchema } from '@/emu'
import LicencesPage from '@/components/about/LicencesPage.vue'
import NewsPage from '@/components/about/NewsPage.vue'
import ControlsView from '@/components/controls/ControlsView.vue'
import CloudSettingsPage from '@/components/cloud/CloudSettingsPage.vue'
import { CLOUD_PAGE, type SettingsSub } from '@/components/shell/route'
import { innerSlide } from '@/components/shell/pageMotion'
import StoragePage from '@/components/storage/StoragePage.vue'
import { STORAGE_FOOT } from '@/components/storage/storage'
import { EVERY_SETTING, useSettingsChanged } from '@/composables/useSettingsChanged'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { AppBarBack, useInnerPage } from '@/design-system/components/app-shell'
import { FieldNote } from '@/design-system/components/field'
import { Input, InputType } from '@/design-system/components/input'
import { SectionPage } from '@/design-system/components/section-page'
import { SideNav } from '@/design-system/components/sidenav'
import { Text, TextTone } from '@/design-system/components/text'
import type { GameFocus } from '@/lib/gameDetails'
import { keyboardSeen, showNavKeys } from '@/lib/inputMode'
import { loadSchema } from '@/lib/settingsModel'
import { focusInitial } from '@/nav'
import FoldedPages from './FoldedPages.vue'
import FolderRows from './FolderRows.vue'
import FoldersPage from './FoldersPage.vue'
import LayoutEditors from './LayoutEditors.vue'
import SchemaPage from './SchemaPage.vue'
import SettingsList from './SettingsList.vue'
import SettingsOverview from './SettingsOverview.vue'
import SettingsResults from './SettingsResults.vue'
import SubpageHost from './SubpageHost.vue'
import { OVERVIEW, shownOn } from './settingsPage'
import { PAD, SPACE } from './settingsNav'
import { listShown, SettingsPane } from './settingsPane'
import { useAsidePages } from './useAsidePages'
import { useLayoutEditing } from './useLayoutEditing'
import { useLitRow } from './useLitRow'
import { usePageMoves, type ControlsArrival } from './usePageMoves'
import { useResultRows } from './useResultRows'
import { useResultsReturn } from './useResultsReturn'
import { useSettingsCategories } from './useSettingsCategories'
import { useSettingsController } from './useSettingsController'
import { ASIDE_ROWS, useSettingsPlace } from './useSettingsPlace'
import { useSettingsScope } from './useSettingsScope'
import { useSettingsSections } from './useSettingsSections'
import { useSettingsValues } from './useSettingsValues'
import { useSubpages } from './useSubpages'
import { useTvKeys } from './useTvKeys'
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
  controlsArrival?: ControlsArrival | null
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
const { t } = useI18n()

const schema = ref<SettingsSchema | null>(null)
const byKey = computed(() => new Map((schema.value?.entries ?? []).map(e => [e.key, e])))
const place = useSettingsPlace(props)
const { page, query, searching, oneColumn, layout, searchOpen, searchScreen, pane, root, mainBox } =
  place
const { aside, lit, findRow, onlyChanged, returnTo } = place
const pageEntries = computed(() => (schema.value ? shownOn(schema.value, page.value) : []))

const scopeBar = useSettingsScope(pageEntries, props.game)
const { effective, scope, levelName } = scopeBar
const store = useSettingsValues(schema, byKey, scope, useErrorSink())
const { values } = store

const { sections, folderSections, blockTitle } = useSettingsSections(
  place,
  schema,
  byKey,
  values,
  scope,
  effective,
)
const resultRows = useResultRows(schema, scopeBar)
const {
  groups,
  sideGroups,
  folded,
  parent,
  changedOn,
  pageLabel,
  cloudLine,
  schemaPage,
  pageTitle,
  pageLead,
} = useSettingsCategories(place, schema, values, effective, () => !!subpage.value)

// ---- The moves between places (the callbacks reach the composables made further down)
const shell = {
  inControls: () => props.inControls,
  arrival: () => props.controlsArrival,
  openControls: () => emit('openControls'),
  leaveControls: (p: string | null) => emit('leaveControls', p),
}
const { pick, pickPage, pickInPage, pickFromList, backFromPage, showList, controlsVisit } =
  usePageMoves(place, shell, {
    dropSubpage: () => dropSubpage(),
    backToResults: () => backToResults(),
    openSpace: () => choose('saves.space'),
    parent: () => parent.value,
  })
const { subpage, saveGame, openSubpage, closeSubpage, dropSubpage, opens } = useSubpages(
  place,
  props,
  { backToResults: () => backToResults(), pickPage, leave: () => emit('leave') },
)
const { choose, closeAside, closeSpace, leaveOnClose, fromElsewhere } = useAsidePages(place, {
  pick,
  showList,
  backToResults: () => backToResults(),
  chooseBackground: store.chooseBackground,
  leave: () => emit('leave'),
})
const { editing, choosing, editScreens, chooseConsole, closeEditor } = useLayoutEditing(
  scope,
  leaveOnClose,
)
const { lightRow, arriveAt, unlight } = useLitRow(place, {
  schema: () => schema.value,
  entry: key => byKey.value.get(key),
  pick,
  subpage: () => subpage.value,
  opens,
  showSubpage: s => (subpage.value = s),
  inControls: shell.inControls,
  openControls: shell.openControls,
})
const { openResult, backToResults } = useResultsReturn(place, {
  lightRow,
  hasSubpage: () => !!subpage.value,
  dropSubpage,
  inControls: shell.inControls,
  openControls: shell.openControls,
  leaveControls: shell.leaveControls,
})

// ---- The phone's search and the page's foot
/** The page's help line on the keyboard and the controller: only with one of them there (#131). */
const navHint = computed(() =>
  showNavKeys(layout.touchDensity.value, keyboardSeen.value, uiMode.pad !== null),
)
useInnerPage(() => (searchScreen.value ? { title: '', back: closeSearch, own: true } : null))
function closeSearch() {
  searchOpen.value = false
  query.value = ''
  void nextTick(() => mainBox.value && focusInitial(mainBox.value))
}
const titleId = useId()
const footId = useId()
provide(STORAGE_FOOT, footId)

/** A recent change opens its page, at the level it was made when the page has it. */
function openRecent(r: SettingRecent) {
  const e = byKey.value.get(r.key)
  if (!e) return
  pickPage(e.page)
  scopeBar.goTo(r.level, r.console)
}

const schemaPageRef = ref<InstanceType<typeof SchemaPage> | null>(null)
useSettingsController(
  place,
  { schema, byKey, scopeBar, store, schemaPage },
  {
    stepLevel: dir => schemaPageRef.value?.step(dir) ?? false,
    backToResults,
    closeSearch,
    backFromPage,
    hasParent: () => !!parent.value,
  },
)

const litRow = props.row ?? null
const editRow = props.editRow ?? false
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
    fromElsewhere()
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
        if (!root.value?.contains(document.activeElement)) place.focusCategory()
      } else if (root.value) focusInitial(root.value, { unlessMoved: true })
    })
})
useSettingsChanged(EVERY_SETTING, store.onChanged)

const { trackFocus } = useTvKeys(schema, () => ({
  searching: searching.value,
  aside: place.aside.value,
  schemaPage: schemaPage.value,
  overview: page.value === OVERVIEW,
  controls: page.value === PAD,
  allSaves: subpage.value === 'allSaves',
  recentGlobal: store.recent.value.some(r => r.level === 'global'),
  twoLevels: scopeBar.scoped.value && scopeBar.levels.value.length > 1,
}))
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
            :ref="place.pageColumn"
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
                <FolderRows
                  :sections="folderSections"
                  :block-title="blockTitle"
                  :schema="schema"
                  :scope-bar="scopeBar"
                  :store="store"
                  :lit="lit"
                />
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
                <FoldedPages v-else-if="folded" :pages="folded.pages ?? []" @pick="pickInPage" />
                <SchemaPage
                  v-else
                  ref="schemaPageRef"
                  v-model:only-changed="onlyChanged"
                  :page="page"
                  :searching="searching"
                  :one-column="oneColumn"
                  :sections="sections"
                  :block-title="blockTitle"
                  :schema="schema"
                  :by-key="byKey"
                  :scope-bar="scopeBar"
                  :store="store"
                  :lit="lit"
                  @pick="pickInPage"
                  @open-subpage="openSubpage"
                  @open-pad="pick(PAD)"
                  @open-cloud="pickPage(CLOUD_PAGE)"
                  @open-video="pickInPage('video')"
                  @choose="choose"
                  @edit="editScreens"
                />
                <!-- The keys' help line, under «Impostazioni più usate» too (r11 «Impostazioni» -d). -->
                <FieldNote v-if="navHint">{{ t('settingsUi.hint') }}</FieldNote>
              </SectionPage>
            </Transition>
            <SubpageHost
              :subpage="subpage"
              :hidden="searching"
              :one-column="oneColumn"
              :save-game="saveGame"
              @close="closeSubpage"
              @open="openSubpage"
              @open-details="g => emit('openDetails', g)"
              @open-library="emit('openLibrary')"
            />
          </div>
        </Transition>
      </div>
    </main>
    <!-- The phone's fixed action bar of «Spazio»'s sub-pages, under the page and on the
         Navigation, full width (StorageDeleteBar). Empty elsewhere. -->
    <div :id="footId" />

    <LayoutEditors
      :editing="editing"
      :choosing="choosing"
      @choose="chooseConsole"
      @close="closeEditor"
    />
  </div>
</template>
