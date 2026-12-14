<script setup lang="ts">
// The Library section (board L01 · Desktop · Libreria, Libreria2 17/11): «I tuoi giochi»: the
// console chips, the order (`library.sort`, Global) and the L03 panel, the cover grid. On the
// computer's grid the game played last is its wide first tile under the order «ultima partita»
// (#223, LastPlayedTile: «Riprendi» opens it and loads its newest quick save, «Salvataggi» shows
// its saves); the list view keeps «Continua a giocare» above it, with up to four games. Around it: E01 banners for folders
// that are not reachable (their games stay, faded), the scan progress, L11 «N giochi aggiunti»
// after a scan. A game that cannot start says why and offers the way back (GameUnavailableDialog,
// AppShell's). A cover's click opens its game details (L04, #34); back from the details focuses
// the cover again (`returnTo`, from the shell's route). No games at all: L02 (LibraryEmpty).
//
// Controller / keyboard: the shell's nav scope covers this view; L03 and «…» open their own.
//
// TV mode (#30): with games, the same library as shelves (tv/TvLibrary.vue), the same open and
// details; without, or until loaded, this view as on the desk.
//
// The phone (#29, owner 2026-11-22, mockup «Libreria sul telefono»): no «Continua a giocare»
// and no heading; its own toolbar (PhoneLibraryToolbar: short console names, the order, Lista /
// Griglia, «+ Aggiungi»); the games as a list (GameList, the phone's default) or a compact grid
// (CoverGrid `compact`), as `library.view` says for this device. The game played last carries
// «Riprendi» on its row or cover (`resumeTarget`), the others «Gioca» (the list) or nothing (the
// grid). The desktop shows the list too when the user picks it in Settings, with «Continua a
// giocare» above it and «Gioca» on every row.
//
// L11 says every scan since it was closed (lib/library.ts `mergeSummary`) and is seen once: it
// closes when this view goes (another section, a game's details, a game; #127).
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FunnelX, TriangleAlert } from '@lucide/vue'
import TvLibrary from '@/components/library/tv/TvLibrary.vue'
import { Button } from '@/design-system-legacy/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { useAddGames } from '@/composables/useAddGames'
import { useGameUnavailable } from '@/composables/useGameUnavailable'
import type { GameId, LibraryGame } from '@/emu'
import { library } from '@/lib/library'
import ContinuePlaying from './ContinuePlaying.vue'
import CoverGrid from './CoverGrid.vue'
import GameList from './GameList.vue'
import LibraryToolbar from './LibraryToolbar.vue'
import PhoneLibraryToolbar from './PhoneLibraryToolbar.vue'
import {
  lastPlayedTile,
  recentlyPlayed,
  resumeTarget,
  showReconnectHint,
  unreachableFolders,
  type UnreachableFolder,
} from './libraryView'
import ScanProgress from './ScanProgress.vue'
import ScanSummary from './ScanSummary.vue'
import UnreachableBanner from './UnreachableBanner.vue'
import { useCoverMenu } from './useCoverMenu'
import GameRenameDialog from '@/components/cover/GameRenameDialog.vue'
import { useForegroundGame } from './useForegroundGame'
import { useLibraryFilters } from './useLibraryFilters'
import { useLibraryFocus } from './useLibraryFocus'
import { useLibrarySort } from './useLibrarySort'
import { useGamesView } from './useGamesView'
import { useResumePoints } from './useResumePoints'
import LibraryEmpty from './LibraryEmpty.vue'

const props = defineProps<{
  /** Back from this game's details: its cover takes the first focus (read on mount). */
  returnTo: GameId | null
  /** Settings' «Giochi nascosti» (#112): L03's «Nascosti» switch on (read on mount); in TV
   * mode the desk's grid, whose switch shows them (the shelves leave hidden games out). */
  showHidden: boolean
}>()
const emit = defineEmits<{
  /** `slot`: the quick save to load once the game runs («Riprendi»). */
  open: [game: LibraryGame, slot?: number]
  /** «Salvataggi» on a «Continua a giocare» card: the Saves section on that game. */
  openSaves: [LibraryGame]
  /** L04: the game's details. */
  details: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const unavailable = useGameUnavailable()

const root = ref<HTMLElement | null>(null)

const { sort, setSort, resetSort } = useLibrarySort(failWith)
const { show, consoleFilter, chips, games, filtering, toggleShow, clearShow, clearFilters } =
  useLibraryFilters(sort)
const showingHidden = props.showHidden
if (showingHidden) show.hidden = true
/** L03 «Ripristina»: the switches off and the order back to its default. */
async function resetFilters() {
  clearShow()
  await resetSort()
}

const recent = computed(() => recentlyPlayed(library.games))
/** The phone (upright or on its side): its toolbar, no «Continua a giocare», «Riprendi» in place. */
const { touchDensity: phone } = useDeviceLayout()
const { view, setView } = useGamesView(() => (phone.value ? 'list' : 'grid'), failWith)
/** The computer's grid: the game played last as its wide first tile (#223), or none. */
const last = computed(() =>
  !phone.value && view.value === 'grid' ? lastPlayedTile(games.value, sort.value) : null,
)
// «Riprendi» points: the games played last, and the wide first tile's game (the filters may make
// it another).
const needResume = computed(() =>
  last.value ? [last.value, ...recent.value.filter(g => g.id !== last.value?.id)] : recent.value,
)
const resume = useResumePoints(needResume, failWith)
const foreground = useForegroundGame(recent, games)
const { menuFor, toggleMenu, closeMenu, setFlags, setSeparated, renaming, rename, closeRename } =
  useCoverMenu(failWith, useSeparateGame())

/** The game whose row or cover carries «Riprendi» on the phone. */
const resumeId = computed(() => (phone.value ? resumeTarget(recent.value, resume.value) : null))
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

// ---- Folders and files: L02 / «Aggiungi giochi», E01 ----

const { busy, addFolder, addFiles, replaceFolder } = useAddGames()
/** A picker of «Aggiungi giochi» is open: its button turns. */
const adding = computed(() => busy.value?.kind === 'folder' || busy.value?.kind === 'files')
/** E01: the picker replacing this folder is open (its button turns). */
const replacing = (f: UnreachableFolder) =>
  busy.value?.kind === 'replace' && busy.value.path === f.path
const unreachable = computed(() => unreachableFolders(library.folders, library.games))

// L11 seen: leaving the view closes it, as its close button does.
onBeforeUnmount(() => (library.summary = null))

/** TV mode with games: the shelves. */
const shelves = computed(
  () => uiMode.tv && !showingHidden && library.loaded && library.games.length > 0,
)
</script>

<template>
  <TvLibrary
    v-if="shelves"
    :games="library.games"
    :return-to="returnTo"
    @open="open"
    @details="g => emit('details', g)"
  />
  <!-- In TV mode the shell leaves the library flush (its shelves reach the edge): the desk's
       view keeps its own room. -->
  <div v-else ref="root" class="flex flex-1 flex-col gap-legacy-16 tv:p-legacy-32">
    <UnreachableBanner
      v-for="f in unreachable"
      :key="f.path"
      :folder="f"
      :replacing="replacing(f)"
      :adding-files="busy?.kind === 'files'"
      @replace="replaceFolder(f.path, f.access === 'permissionLost')"
      @add-files="addFiles"
    />
    <ScanProgress v-if="library.scanning" :progress="library.progress" />
    <ScanSummary
      v-if="library.summary"
      :summary="library.summary"
      @close="library.summary = null"
    />

    <LibraryEmpty
      v-if="library.loaded && library.games.length === 0"
      :error="library.error"
      :choosing="busy?.kind === 'folder'"
      :adding-files="busy?.kind === 'files'"
      @choose-folder="addFolder"
      @add-files="addFiles"
    />

    <template v-else-if="library.loaded">
      <PhoneLibraryToolbar
        v-if="phone && view"
        v-model:console="consoleFilter"
        :view="view"
        :chips="chips"
        :sort="sort"
        :show="show"
        :adding="adding"
        @update:view="setView"
        @sort="setSort"
        @toggle="toggleShow"
        @reset="resetFilters"
        @add-folder="addFolder"
        @add-files="addFiles"
      />
      <template v-else-if="view">
        <ContinuePlaying
          v-if="view === 'list' && recent.length"
          :games="recent"
          :resume="resume"
          @resume="resumeGame"
          @open-saves="g => emit('openSaves', g)"
          @foreground="foreground"
        />
        <LibraryToolbar
          v-model:console="consoleFilter"
          :chips="chips"
          :initial-chip="view !== 'list' || !recent.length"
          :sort="sort"
          :show="show"
          :adding="adding"
          @sort="setSort"
          @toggle="toggleShow"
          @reset="resetFilters"
          @add-folder="addFolder"
          @add-files="addFiles"
        />
      </template>
      <!-- Until `library.view` is read (after the device, both from the settings schema), no
           toolbar and no games: never one layout and then the other. -->
      <GameList
        v-if="view === 'list'"
        :games="games"
        :resume-id="resumeId"
        :anchor="anchor"
        @details="g => emit('details', g)"
        @play="g => open(g)"
        @resume="resumeGame"
        @foreground="foreground"
      />
      <CoverGrid
        v-else-if="view === 'grid'"
        :games="games"
        :menu-for="menuFor"
        :anchor="anchor"
        :compact="phone"
        :resume-id="resumeId"
        :last="last"
        :last-point="last ? resume[last.id] : undefined"
        @details="g => emit('details', g)"
        @play="g => open(g)"
        @resume="resumeGame"
        @open-saves="g => emit('openSaves', g)"
        @toggle-menu="toggleMenu"
        @close-menu="closeMenu"
        @flags="setFlags"
        @rename="rename"
        @separated="setSeparated"
        @foreground="foreground"
      />
      <div v-if="games.length === 0" class="flex flex-wrap items-center gap-legacy-8">
        <p class="m-legacy-0 text-legacy-ink-muted">{{ t('library.noneShown') }}</p>
        <Button v-if="filtering" :icon="FunnelX" @click="clearFilters">
          {{ t('library.clearFilters') }}
        </Button>
      </div>
      <p v-if="showReconnectHint(unreachable)" class="m-legacy-0 text-legacy-ink-muted">
        <TriangleAlert
          class="flex-none legacy-align-icon text-legacy-warning"
          :size="14"
          :stroke-width="1.75"
          aria-hidden="true"
        />
        {{ t('library.unreachable.hint') }}
      </p>
    </template>
    <!-- #192: «…» › «Rinomina…» of a cover. -->
    <GameRenameDialog v-if="renaming" :game="renaming" @close="closeRename" />
  </div>
</template>
