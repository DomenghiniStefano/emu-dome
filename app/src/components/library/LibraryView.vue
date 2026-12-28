<script setup lang="ts">
// The Library section (package SCHERMATE.md 02, L01 L02 L03 L11; Kit «SectionPage»): «Libreria»
// with «Aggiungi giochi…» in its head (on the phone the bar's +, AppShell), the page states
// (LibraryBanners: a search running, the files it skipped, the folders not reachable), «Continua a
// giocare» (ContinuePlaying, up to four games, whatever the filters), then «I tuoi giochi»:
// «Ordina e filtra» in its head (LibrarySortButton), the chips under it (LibraryToolbar), the games
// as covers (CoverGrid) or as a list (GameList), as `library.view` says for this device (the list
// on a phone, the covers elsewhere). No games at all: L02 (LibraryEmpty), or the search's scene
// while one runs (LibraryScan); none left by the filters: «Nessun gioco con questi filtri»
// (`ed-illo--filters`) and «Togli i filtri». What a search added: a Snackbar (useScanSnackbar).
//
// A game opens its details (L04, #34); back from them, its cover takes the focus again
// (`returnTo`, from the shell's route). A game that cannot start says why and offers the way back
// (GameUnavailableDialog, AppShell's). «Riprendi» picks up from the newest save
// (useResumePoints); a «Continua a giocare» card opens the details, its «Riprendi» the game; a
// list row's ▷ resumes any game played before, plays one never played.
//
// The phone on its side: «Continua a giocare» a column on the left, the games beside it.
// TV mode (#30): with games, tv/TvLibrary.vue; without, or with the hidden games shown (Settings'
// «Giochi nascosti», #112: the shelves leave them out), this view in TV's sizes.
//
// E10's skipped files (lib/library.ts `summary`, the newest scan's count) are seen once: the Banner
// closes when this view goes (another section, a game's details, a game; #127).
import { computed, markRaw, nextTick, onBeforeUnmount, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FunnelX } from '@lucide/vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape, IlloScene } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage } from '@/design-system/components/section-page'
import { cn } from '@/design-system/lib/cn'
import TvLibrary from '@/components/library/tv/TvLibrary.vue'
import GameRenameDialog from '@/components/cover/GameRenameDialog.vue'
import { usePageAction } from '@/components/shell/usePageAction'
import { useAddGames } from '@/composables/useAddGames'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useGameUnavailable } from '@/composables/useGameUnavailable'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import type { GameId, LibraryGame } from '@/emu'
import { library } from '@/lib/library'
import { focusInitial } from '@/nav'
import AddGamesMenu from './AddGamesMenu.vue'
import ContinuePlaying from './ContinuePlaying.vue'
import CoverGrid from './CoverGrid.vue'
import GameList from './GameList.vue'
import LibraryBanners from './LibraryBanners.vue'
import LibraryEmpty from './LibraryEmpty.vue'
import LibraryScan from './LibraryScan.vue'
import LibrarySortButton from './LibrarySortButton.vue'
import LibraryToolbar from './LibraryToolbar.vue'
import { recentlyPlayed, unreachableFolders } from './libraryView'
import { useCoverMenu } from './useCoverMenu'
import { useForegroundGame } from './useForegroundGame'
import { useGamesView } from './useGamesView'
import { useLibraryFilters } from './useLibraryFilters'
import { useLibraryFocus } from './useLibraryFocus'
import { useLibrarySort } from './useLibrarySort'
import { resumeSlotOf, useResumePoints } from './useResumePoints'
import { useScanSnackbar } from './useScanSnackbar'
import { LIVE, PAGE_SIDE, PAGE_SIDE_GAMES, PAGE_SIDE_WIDE } from './variants'

const props = defineProps<{
  /** Back from this game's details: its cover takes the first focus (read on mount). */
  returnTo: GameId | null
  /** Settings' «Giochi nascosti» (#112): L03's «Anche i giochi nascosti» on (read on mount); in
   * TV mode this view, whose switch shows them (the shelves leave hidden games out). */
  showHidden: boolean
}>()
const emit = defineEmits<{
  /** `slot`: the quick save to load once the game runs («Riprendi»). */
  open: [game: LibraryGame, slot?: number]
  /** No longer emitted (a «Continua a giocare» card opens the details now, package DS.md
   * «ContinueCard»): kept declared while AppShell still listens to it, so its listener does not
   * fall through to this view's several roots. Goes with AppShell's `@open-saves`. */
  openSaves: [LibraryGame]
  /** L04: the game's details. */
  details: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const unavailable = useGameUnavailable()

const { sort, setSort, resetSort } = useLibrarySort(failWith)
const { show, consoles, chips, games, filtering, setConsole, toggleShow, clearShow, clearFilters } =
  useLibraryFilters(sort)
const showingHidden = props.showHidden
if (showingHidden) show.hidden = true
/** L03 «Ripristina»: the switches off and the order back to its default. */
async function resetFilters() {
  clearShow()
  await resetSort()
}

const recent = computed(() => recentlyPlayed(library.games))
const { touchDensity: phone } = useDeviceLayout()
const { view, setView } = useGamesView(() => (phone.value ? 'list' : 'grid'), failWith)
const resume = useResumePoints(recent, failWith)
const foreground = useForegroundGame(recent, games)
const { menuFor, setMenu, setFlags, setSeparated, renaming, rename, closeRename } = useCoverMenu(
  failWith,
  useSeparateGame(),
)

const page = useTemplateRef<{ $el: HTMLElement }>('page')
const root = computed(() => page.value?.$el ?? null)
// The way back from a game's details is read once, here: the shell's route lets go of it while
// `library.view` is still being read, before the games mount.
const anchor = props.returnTo
useLibraryFocus(root, anchor, () => view.value !== null)

/** Opens a game, or says why not (its folder or file not reachable) with the way back. */
function open(g: LibraryGame, slot?: number) {
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('open', g, slot)
}
/** «Riprendi»: from where `useResumePoints` found the newest save. */
const resumeGame = (g: LibraryGame) => open(g, resume.value[g.id]?.slot ?? undefined)
/** A cover's «Gioca» / «Riprendi»: resumes when its newest save is known. */
const playTile = (g: LibraryGame) => (resume.value[g.id] ? resumeGame(g) : open(g))
/** A row's ▷: «Riprendi: <gioco>» for a game played before, from its newest save (read now when
 * «Continua a giocare» has not), else «Gioca: <gioco>». */
async function playRow(g: LibraryGame) {
  if (g.lastPlayed === null || !g.available) return open(g)
  open(g, await resumeSlotOf(g, resume.value))
}

const { busy, addFolder, addFiles } = useAddGames()
const unreachable = computed(() => unreachableFolders(library.folders, library.games))
const empty = computed(() => library.loaded && library.games.length === 0)
// r02 L01 `-p`: the phone's «Aggiungi giochi» in the shell's bar, the library having games.
const addGamesMenu = { menu: markRaw(AddGamesMenu) }
usePageAction(() => (phone.value && library.loaded && !empty.value ? addGamesMenu : null))

// L11 seen: leaving the view closes it, as its close button does.
onBeforeUnmount(() => (library.summary = null))
// a02-016: what a search added, a Snackbar once it ends.
useScanSnackbar(useToasts().notify)

/** «Togli i filtri»: the games come back and the button goes; the page's first focus takes it. */
async function clearAll() {
  clearFilters()
  await nextTick()
  if (root.value) focusInitial(root.value)
}

/** TV mode with games: the shelves. */
const shelves = computed(
  () => uiMode.tv && !showingHidden && library.loaded && library.games.length > 0,
)
/** The phone on its side with «Continua a giocare»: two columns. */
const side = computed(() => !empty.value && recent.value.length > 0)
</script>

<template>
  <TvLibrary
    v-if="shelves"
    :games="library.games"
    :return-to="returnTo"
    :menu-for="menuFor"
    @open="open"
    @details="g => emit('details', g)"
    @menu="setMenu"
    @flags="setFlags"
    @rename="rename"
    @separated="setSeparated"
  />
  <SectionPage
    v-else
    ref="page"
    :title="t('shell.library')"
    :tab-title="uiMode.tv"
    :class="side && PAGE_SIDE"
  >
    <!-- Not in TV: its frame (`-t`) has none. -->
    <template v-if="library.loaded && !empty && !phone && !uiMode.tv" #actions
      ><AddGamesMenu
    /></template>
    <LibraryBanners
      :folders="unreachable"
      :phone="phone"
      :class="PAGE_SIDE_WIDE"
      @close="library.summary = null"
    />
    <!-- a02-015 / a02-023: the search in an empty library is the scene, in place of L02. -->
    <LibraryScan v-if="empty && library.scanning" :phone="phone" />
    <LibraryEmpty
      v-else-if="empty"
      :error="library.error"
      :phone="phone"
      :choosing="busy?.kind === 'folder'"
      :adding-files="busy?.kind === 'files'"
      @choose-folder="addFolder"
      @add-files="addFiles"
    />
    <!-- Until `library.view` is read (after the device, both from the settings schema), no games:
         never one layout and then the other. -->
    <template v-else-if="library.loaded && view">
      <ContinuePlaying
        v-if="recent.length"
        :games="recent"
        :resume="resume"
        @resume="resumeGame"
        @details="g => emit('details', g)"
        @foreground="foreground"
      />
      <LabelledBlock :title="t('library.yourGames')" :class="cn(side && PAGE_SIDE_GAMES)">
        <template #actions
          ><LibrarySortButton
            :sort="sort"
            :show="show"
            :phone="phone"
            :view="view"
            @sort="setSort"
            @toggle="toggleShow"
            @view="setView"
            @reset="resetFilters"
        /></template>
        <LibraryToolbar
          :chips="chips"
          :consoles="consoles"
          :show="show"
          :phone="phone"
          :initial="!recent.length"
          @console="setConsole"
          @toggle="toggleShow"
        />
        <GameList
          v-if="view === 'list'"
          :games="games"
          :anchor="anchor"
          @details="g => emit('details', g)"
          @play="playRow"
          @foreground="foreground"
        />
        <CoverGrid
          v-else
          :games="games"
          :menu-for="menuFor"
          :anchor="anchor"
          :resume="resume"
          :compact="phone"
          @details="g => emit('details', g)"
          @play="playTile"
          @menu="setMenu"
          @flags="setFlags"
          @rename="rename"
          @separated="setSeparated"
          @foreground="foreground"
        />
        <!-- Always there, so «Nessun gioco corrisponde…» is announced when the filters empty the
             list (a region inserted with its text is not). -->
        <p role="status" :class="LIVE">{{ games.length === 0 ? t('library.noneShown') : '' }}</p>
        <!-- a02-010: `ed-illo--filters` in the compact empty state, «Togli i filtri» its action. -->
        <EmptyState
          v-if="games.length === 0"
          :shape="EmptyStateShape.Compact"
          :illo="IlloScene.Filters"
          :title="t('library.noneShown')"
        >
          <template v-if="filtering" #actions>
            <Button :size="ButtonSize.Small" :icon="FunnelX" @click="clearAll">{{
              t('library.clearFilters')
            }}</Button>
          </template>
        </EmptyState>
      </LabelledBlock>
    </template>
  </SectionPage>
  <!-- #192: «…» › «Rinomina…» of a cover, on the desk and on TV's shelves (Start's Menu). -->
  <GameRenameDialog v-if="renaming" :game="renaming" @close="closeRename" />
</template>
