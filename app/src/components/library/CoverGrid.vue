<script setup lang="ts">
// The cover grid of «I tuoi giochi»: as many columns as fit, each at least `library-tile` (`library-tile-wide`
// from a 1600 px window), the tiles growing to fill the row (#223). With `last` (the computer's
// order «Ultima partita», its game the list's first) that game is the wide first tile
// (LastPlayedTile, two columns once three fit); the window and the steps count it as two cells.
// `compact` (the phone, #29, mockup «Libreria sul telefono» B): CompactTile, each at least
// `capsule-touch` upright (three columns) and `capsule-touch-side` on its side (five or six), each
// with its play button in the cover's corner, «Riprendi» on the game played last (`resumeId`).
// Always rendered, empty too: the view's gaps around it stay the same.
//
// Windowed (Trello #91, useCoverWindow.ts): only the rows near the screen are in the DOM, the
// grid's padding stands for the others, so the scroll height is the whole list's. The covers
// still load lazily (GameCover). The grid holds the focus itself (no ring) only while its
// focused tile is scrolled out of the DOM. The controller and the arrows move inside it by row and
// column (useCoverGridNav.ts; the compact grid by the list's steps, coverGridNav.ts `listStep`), and leave it at
// its edges by nav.ts's spatial rule.
import { ref, watch } from 'vue'
import type { GameId, LibraryGame } from '@/emu'
import type { ResumePoint } from '@/lib/gameDetails'
import { versionCount } from '@/lib/families'
import { libraryFamilies } from '@/lib/library'
import CompactTile from './CompactTile.vue'
import CoverTile from './CoverTile.vue'
import LastPlayedTile from './LastPlayedTile.vue'
import { coverStep, listStep, type CellStep } from './coverGridNav'
import { useCoverGridNav } from './useCoverGridNav'
import { useCoverWindow } from './useCoverWindow'

const props = withDefaults(
  defineProps<{
    games: LibraryGame[]
    /** The id of the game whose «…» menu is open. */
    menuFor: string | null
    /** A game whose row is rendered first (back from its details), read on mount. */
    anchor: GameId | null
    /** The phone's compact grid. */
    compact?: boolean
    /** In the compact grid, the game whose cover carries «Riprendi», or none. */
    resumeId?: GameId | null
    /** The game played last when it is the list's first and drawn wide (#223), or none. */
    last?: LibraryGame | null
    /** Where `last`'s «Riprendi» picks up. */
    lastPoint?: ResumePoint
  }>(),
  { compact: false, resumeId: null, last: null, lastPoint: undefined },
)
const emit = defineEmits<{
  details: [LibraryGame]
  play: [LibraryGame]
  resume: [LibraryGame]
  openSaves: [LibraryGame]
  toggleMenu: [LibraryGame, Event]
  closeMenu: []
  flags: [LibraryGame, { favourite?: boolean; hidden?: boolean }]
  /** «Rinomina…» (#192). */
  rename: [LibraryGame]
  /** «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192). */
  separated: [LibraryGame, boolean]
  /** The pointer or the focus is on this game: its cover tints the haze. */
  foreground: [LibraryGame]
}>()

const grid = ref<HTMLElement | null>(null)
const wide = () => !props.compact && props.last !== null && props.games[0]?.id === props.last.id
const win = useCoverWindow(grid, () => props.games, props.anchor, undefined, wide)
const { visible, style } = win
const step: CellStep = (from, dir, shape) =>
  props.compact ? listStep(from, dir, shape) : coverStep(from, dir, shape)
useCoverGridNav(grid, () => props.games, win, {
  step,
  // A tile's play button is a step of its own when the game can start (the list's rule).
  playable: (games, i) => games[i]?.available ?? false,
})

// A «…» menu whose tile leaves the DOM closes with it.
watch(visible, shown => {
  if (props.menuFor !== null && !shown.some(g => g.id === props.menuFor)) emit('closeMenu')
})
</script>

<template>
  <div
    ref="grid"
    class="legacy-focus-ring-off grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-library-tile),1fr))] gap-legacy-12 library-wide:grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-library-tile-wide),1fr))] touch:grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-capsule-touch),1fr))] touch:gap-x-legacy-8 touch:landscape:grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-capsule-touch-side),1fr))]"
    :style="style"
  >
    <template v-if="compact">
      <CompactTile
        v-for="g in visible"
        :key="g.id"
        :game="g"
        :resume="g.id === resumeId"
        :versions="versionCount(libraryFamilies, g.id)"
        @mouseenter="emit('foreground', g)"
        @focusin="emit('foreground', g)"
        @details="emit('details', g)"
        @play="emit('play', g)"
        @resume="emit('resume', g)"
      />
    </template>
    <template v-else>
      <template v-for="g in visible" :key="g.id">
        <LastPlayedTile
          v-if="win.lead.value > 0 && g.id === last?.id"
          :game="g"
          :point="lastPoint"
          :versions="versionCount(libraryFamilies, g.id)"
          @mouseenter="emit('foreground', g)"
          @focusin="emit('foreground', g)"
          @details="emit('details', g)"
          @resume="emit('resume', g)"
          @open-saves="emit('openSaves', g)"
        />
        <CoverTile
          v-else
          :game="g"
          :versions="versionCount(libraryFamilies, g.id)"
          :menu-open="menuFor === g.id"
          @mouseenter="emit('foreground', g)"
          @focusin="emit('foreground', g)"
          @details="emit('details', g)"
          @play="emit('play', g)"
          @toggle-menu="e => emit('toggleMenu', g, e)"
          @close-menu="emit('closeMenu')"
          @flags="f => emit('flags', g, f)"
          @rename="emit('rename', g)"
          @separated="s => emit('separated', g, s)"
        />
      </template>
    </template>
  </div>
</template>
