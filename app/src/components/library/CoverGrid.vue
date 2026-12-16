<script setup lang="ts">
// «I tuoi giochi» as covers (Kit «CoverTile», `ed-tiles`, r02 L01): automatic columns (CoverTiles),
// each game a CoverTile: the whole tile opens its details; on the desktop «Riprendi» (a game with a
// save to pick up from, `resume`) or «Gioca» and «…» (GameTileMenu) over the cover under the
// pointer or with the focus in the tile. On the phone (`compact`) and in TV the tile has no
// buttons: it opens the details (in TV X plays and Start opens the Menu, CoverTile's own).
//
// Windowed (Trello #91, useCoverWindow.ts): only the rows near the screen are in the DOM, the
// grid's padding stands for the others, so the scroll height is the whole list's. The grid holds
// the focus itself (no ring) only while its focused tile is scrolled out of the DOM. The controller
// and the arrows move inside it by row and column (useCoverGridNav.ts: `coverStep` over the
// cover, «Gioca» and «…» on the desktop; the covers alone, `listStep`, where the tile has no
// buttons), and leave it at its edges by nav.ts's spatial rule.
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CoverTile, CoverTiles } from '@/design-system/components/cover-tile'
import { uiMode } from '@/composables/useUiMode'
import type { GameId, LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import { versionCount } from '@/lib/families'
import type { ResumePoint } from '@/lib/gameDetails'
import { library, libraryFamilies } from '@/lib/library'
import { coverStep, listStep, type CellStep } from './coverGridNav'
import GameTileMenu from './GameTileMenu.vue'
import { missingOf } from './libraryView'
import { useCoverGridNav } from './useCoverGridNav'
import { TILE_OF, useCoverWindow } from './useCoverWindow'

const props = withDefaults(
  defineProps<{
    games: LibraryGame[]
    /** The id of the game whose Menu «…» is open. */
    menuFor: string | null
    /** A game whose row is rendered first (back from its details), read on mount. */
    anchor: GameId | null
    /** Where «Riprendi» picks up, by game (the games played last). */
    resume: Record<string, ResumePoint>
    /** The phone's grid: no buttons on the tiles. */
    compact?: boolean
  }>(),
  { compact: false },
)
const emit = defineEmits<{
  details: [LibraryGame]
  /** «Gioca» / «Riprendi» (the caller resumes when there is a point). */
  play: [LibraryGame]
  menu: [LibraryGame, boolean]
  flags: [LibraryGame, { favourite?: boolean; hidden?: boolean }]
  /** «Rinomina…» (#192). */
  rename: [LibraryGame]
  /** «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192). */
  separated: [LibraryGame, boolean]
  /** The pointer or the focus is on this game: its cover tints the haze. */
  foreground: [LibraryGame]
}>()

const { t } = useI18n()

const tiles = useTemplateRef<{ $el: HTMLElement }>('tiles')
const grid = computed(() => tiles.value?.$el ?? null)
const win = useCoverWindow(grid, () => props.games, props.anchor)
const { visible, style } = win
/** The tile's buttons show only on the desktop. */
const buttons = () => !props.compact && !uiMode.tv
const step: CellStep = (from, dir, shape) =>
  buttons() ? coverStep(from, dir, shape) : listStep(from, dir, shape)
useCoverGridNav(grid, () => props.games, win, {
  step,
  // A tile's «Gioca» is a step of its own when the game can start (the list's rule).
  playable: (games, i) => buttons() && (games[i]?.available ?? false),
})

const resumes = (g: LibraryGame) => {
  const point = props.resume[g.id]
  return !!point && !point.none
}

// A Menu whose tile leaves the DOM closes with it.
watch(visible, shown => {
  const open = props.menuFor
  const game = open === null ? undefined : props.games.find(g => g.id === open)
  if (game && !shown.some(g => g.id === open)) emit('menu', game, false)
})
</script>

<template>
  <CoverTiles ref="tiles" :style="style">
    <CoverTile
      v-for="g in visible"
      :key="g.id"
      v-bind="{ [TILE_OF]: g.id }"
      :title="g.title"
      :color="g.colour"
      :src="g.cover === 'user' ? (g.coverUrl ?? undefined) : undefined"
      :icon="g.cover === 'icon' ? (g.coverUrl ?? undefined) : undefined"
      :console="t(`consoleShort.${g.console}`)"
      :meta="gamePlayedLabel(g)"
      :versions="versionCount(libraryFamilies, g.id)"
      :resume="resumes(g)"
      :missing="missingOf(g, library.folders)"
      :menu="menuFor === g.id"
      @update:menu="(open: boolean) => emit('menu', g, open)"
      @open="emit('details', g)"
      @play="emit('play', g)"
      @mouseenter="emit('foreground', g)"
      @focusin="emit('foreground', g)"
    >
      <template #menu>
        <GameTileMenu
          :game="g"
          @flags="f => emit('flags', g, f)"
          @rename="emit('rename', g)"
          @separated="s => emit('separated', g, s)"
        />
      </template>
    </CoverTile>
  </CoverTiles>
</template>
