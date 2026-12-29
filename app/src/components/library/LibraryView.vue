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
// Games only on Google Drive (E02): tiles among the others in the computer's grid, else «Solo su
// Google Drive» under them, each with «Scarica»; with none on this device, LibraryDriveEmpty. A
// press opens the details, or «Giochi su Google Drive» for a game the library does not keep. TV's
// shelves do not show them (no frame draws them there). With no game here, neither empty state shows
// before Drive has answered: the loading line while its list is read.
//
// A game opens its details (L04, #34); back from them, its cover takes the focus again
// (`returnTo`, from the shell's route). A game that cannot start says why and offers the way back
// (GameUnavailableDialog, AppShell's). A row's ▷, a cover's and a «Continua a giocare» card's button
// resume any game played before, from its newest save found after the Drive pull, and play one never
// played (libraryView.ts `resumes`); a card opens the details.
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
import { List } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import { SectionPage } from '@/design-system/components/section-page'
import { cn } from '@/design-system/lib/cn'
import TvLibrary from '@/components/library/tv/TvLibrary.vue'
import GameRenameDialog from '@/components/cover/GameRenameDialog.vue'
import { usePageAction } from '@/components/shell/usePageAction'
import { useAddGames } from '@/composables/useAddGames'
import { useItemFocusKept } from '@/composables/useItemFocusKept'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useGameUnavailable } from '@/composables/useGameUnavailable'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { useShellJump } from '@/components/shell/useShellJump'
import type { CloudGame, GameId, LibraryGame } from '@/emu'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import { focusInitial } from '@/nav'
import AddGamesMenu from './AddGamesMenu.vue'
import ContinuePlaying from './ContinuePlaying.vue'
import CoverGrid from './CoverGrid.vue'
import DriveGameRow from './DriveGameRow.vue'
import { driveTile, type DriveTileState } from './driveGames'
import GameList from './GameList.vue'
import LibraryBanners from './LibraryBanners.vue'
import LibraryDriveEmpty from './LibraryDriveEmpty.vue'
import LibraryEmpty from './LibraryEmpty.vue'
import LibraryScan from './LibraryScan.vue'
import LibrarySortButton from './LibrarySortButton.vue'
import LibraryToolbar from './LibraryToolbar.vue'
import type { StartAt } from '@/components/game/useGameLaunch'
import { recentlyPlayed, resumes, unreachableFolders } from './libraryView'
import { TILE_OF } from './useCoverWindow'
import { useCoverMenu } from './useCoverMenu'
import { useDriveGames } from './useDriveGames'
import { useFocusKept } from './useFocusKept'
import { useForegroundGame } from './useForegroundGame'
import { useGamesView } from './useGamesView'
import { useLibraryFilters } from './useLibraryFilters'
import { useLibraryFocus } from './useLibraryFocus'
import { useLibrarySort } from './useLibrarySort'
import { useResumePoints } from './useResumePoints'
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
  /** `at`: `newest` for «Riprendi», its newest save found once the game opened. */
  open: [game: LibraryGame, at?: StartAt]
  /** L04: the game's details. */
  details: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const unavailable = useGameUnavailable()

const { sort, setSort, resetSort } = useLibrarySort(failWith)
const { touchDensity: phone } = useDeviceLayout()
const { view, setView } = useGamesView(() => (phone.value ? 'list' : 'grid'), failWith)
const drive = useDriveGames()
const driveById = computed(() => new Map(drive.games.value.map(g => [g.id, g])))
const ownGame = (id: GameId) => library.games.find(g => g.id === id)
const driveTiles = computed(() => drive.games.value.map(g => driveTile(g, ownGame(g.id))))
/** The computer's grid mixes them in (a02-022); the list and the phone keep them apart. */
const mixed = computed(() => view.value === 'grid' && !phone.value)
const {
  show,
  consoles,
  chips,
  games,
  remote,
  filtering,
  setConsole,
  toggleShow,
  clearShow,
  clearFilters,
} = useLibraryFilters(sort, driveTiles, mixed)
const remoteRows = computed(() => remote.value.flatMap(g => driveById.value.get(g.id) ?? []))
function tileState(g: LibraryGame): DriveTileState | undefined {
  const d = driveById.value.get(g.id)
  return d
    ? {
        size: sizeLabel(d.size),
        download: drive.download(d),
        share: drive.share(d),
        menu: ownGame(g.id) !== undefined,
      }
    : undefined
}
const jump = useShellJump()
/** A Drive-only game pressed: its details, or the Cloud's games for one the library has not. */
function openDrive(g: CloudGame) {
  const own = ownGame(g.id)
  if (own) emit('details', own)
  else jump?.('cloudGames')
}
function details(g: LibraryGame) {
  const d = driveById.value.get(g.id)
  if (d) openDrive(d)
  else emit('details', g)
}
function download(g: LibraryGame) {
  const d = driveById.value.get(g.id)
  if (d) void drive.start(d)
}
function stop(g: LibraryGame) {
  const d = driveById.value.get(g.id)
  if (d) void drive.stop(d)
}
/** The library's games on this device. */
const local = computed(() => library.games.filter(g => !driveById.value.has(g.id)))
const showingHidden = props.showHidden
if (showingHidden) show.hidden = true
/** L03 «Ripristina»: the switches off and the order back to its default. */
async function resetFilters() {
  clearShow()
  await resetSort()
}

const recent = computed(() => recentlyPlayed(local.value))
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
function open(g: LibraryGame, at?: StartAt) {
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('open', g, at)
}
/** A row's ▷, a cover's and a card's button: «Riprendi» for a game played before (`resumes`), from
 * its newest save as Rust finds it once the game opened, after the Drive pull; else «Gioca». Nothing
 * is read here: G01 shows from the press. */
const play = (g: LibraryGame) => open(g, resumes(g) ? 'newest' : undefined)

const { busy, addFolder, addFiles } = useAddGames()
const unreachable = computed(() => unreachableFolders(library.folders, library.games))
const empty = computed(() => library.loaded && local.value.length === 0)
/** E02's games: not the ones the user hid, unless shown (Settings' «Giochi nascosti»). */
const downloadable = computed(() =>
  drive.games.value.filter(g => show.hidden || !ownGame(g.id)?.hidden),
)
const onlyDrive = computed(() => empty.value && downloadable.value.length > 0)
/** No game here and Drive yet to answer: which empty state it is is not known. */
const waiting = computed(() => (empty.value ? drive.pending.value : null))
// The search's scene takes the place of the empty state's focused button, and goes when it ends.
useFocusKept(root, [empty, onlyDrive, waiting, () => library.scanning])
// A game downloaded leaves «Solo su Google Drive», or moves in the grid, with the focus on it.
useItemFocusKept(root, TILE_OF)
/** «Aggiungi giochi» in the head or the phone's bar: with games here, and in E02, whose own action
 * is a folder only (a single file, where Android refuses a folder, has no other way in). L02 has
 * both ways itself. */
const canAdd = computed(() => library.loaded && (!empty.value || onlyDrive.value))
// r02 L01 `-p`: the phone's «Aggiungi giochi» in the shell's bar.
const addGamesMenu = { menu: markRaw(AddGamesMenu) }
usePageAction(() => (phone.value && canAdd.value ? addGamesMenu : null))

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
const shelves = computed(() => uiMode.tv && !showingHidden && library.loaded && !empty.value)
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
    <template v-if="canAdd && !phone && !uiMode.tv" #actions><AddGamesMenu /></template>
    <LibraryBanners
      :folders="unreachable"
      :phone="phone"
      :class="PAGE_SIDE_WIDE"
      @close="library.summary = null"
    />
    <!-- a02-015 / a02-023: the search in an empty library is the scene, in place of L02. -->
    <LibraryScan v-if="empty && library.scanning" :phone="phone" />
    <template v-else-if="waiting">
      <Progress v-if="waiting === 'reading'" :label="t('cloud.games.loading')" />
    </template>
    <LibraryDriveEmpty
      v-else-if="onlyDrive"
      :games="downloadable"
      :download="drive.download"
      :share="drive.share"
      :error="library.error"
      :phone="phone"
      :choosing="busy?.kind === 'folder'"
      @open="openDrive"
      @download="drive.start"
      @stop="drive.stop"
      @choose-folder="addFolder"
    />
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
        @play="play"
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
          @play="play"
          @foreground="foreground"
        />
        <CoverGrid
          v-else
          :games="games"
          :menu-for="menuFor"
          :anchor="anchor"
          :compact="phone"
          :drive="tileState"
          @details="details"
          @play="play"
          @download="download"
          @stop="stop"
          @menu="setMenu"
          @flags="setFlags"
          @rename="rename"
          @separated="setSeparated"
          @foreground="foreground"
        />
        <!-- Always there, so «Nessun gioco corrisponde…» is announced when the filters empty the
             list (a region inserted with its text is not). -->
        <p role="status" :class="LIVE">
          {{ games.length + remoteRows.length === 0 ? t('library.noneShown') : '' }}
        </p>
        <!-- a02-010: `ed-illo--filters` in the compact empty state, «Togli i filtri» its action. -->
        <EmptyState
          v-if="games.length + remoteRows.length === 0"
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
      <LabelledBlock
        v-if="remoteRows.length"
        :title="t('library.drive.title')"
        :class="cn(side && PAGE_SIDE_GAMES)"
      >
        <List>
          <DriveGameRow
            v-for="g in remoteRows"
            :key="g.id"
            v-bind="{ [TILE_OF]: g.id }"
            :game="g"
            :download="drive.download(g)"
            :share="drive.share(g)"
            @open="openDrive(g)"
            @download="drive.start(g)"
            @stop="drive.stop(g)"
          />
        </List>
      </LabelledBlock>
    </template>
  </SectionPage>
  <!-- #192: «…» › «Rinomina…» of a cover, on the desk and on TV's shelves (Start's Menu). -->
  <GameRenameDialog v-if="renaming" :game="renaming" @close="closeRename" />
</template>
