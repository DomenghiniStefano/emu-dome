<script setup lang="ts">
// «I tuoi giochi» as a list (Kit «GameRow» in a flush List, r02 L01; `library.view` «Lista», the
// phone's default): one row per game, in the view's order and filters. The whole row opens the
// game's details, its «Gioca» (a Low icon) plays it, or resumes it for the game played last
// (`resumeId`, the phone's «Riprendi» in place, #29).
//
// Windowed like the cover grid (useCoverWindow.ts on one column): only the rows near the screen are
// in the DOM, the list's padding stands for the others. The controller and the arrows move by row,
// and between a row and its button (coverGridNav.ts `listStep`); past the list's edges nav.ts moves
// on spatially.
import { computed, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { GameRow } from '@/design-system/components/game-row'
import { List, ListShape } from '@/design-system/components/list'
import type { GameId, LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import { versionCount } from '@/lib/families'
import { library, libraryFamilies } from '@/lib/library'
import { listStep } from './coverGridNav'
import { missingOf } from './libraryView'
import { useCoverGridNav } from './useCoverGridNav'
import { TILE_OF, useCoverWindow } from './useCoverWindow'

/** A row before it is measured: the 48 px cover (4:5, 60 tall) and the row's padding. */
const ROW_ESTIMATE = 76

const props = defineProps<{
  games: LibraryGame[]
  /** The game whose «Gioca» resumes (the game played last, with a save), or none. */
  resumeId: GameId | null
  /** A game whose row is rendered first (back from its details), read on mount. */
  anchor: GameId | null
}>()
const emit = defineEmits<{
  details: [LibraryGame]
  play: [LibraryGame]
  resume: [LibraryGame]
  /** The pointer or the focus is on this game: its cover tints the haze. */
  foreground: [LibraryGame]
}>()

const { t } = useI18n()

const listRef = useTemplateRef<{ $el: HTMLElement }>('list')
const list = computed(() => listRef.value?.$el ?? null)
const win = useCoverWindow(
  list,
  () => props.games,
  props.anchor,
  () => ROW_ESTIMATE,
)
const { visible, style } = win
useCoverGridNav(list, () => props.games, win, {
  step: listStep,
  playable: (games, i) => games[i]?.available ?? false,
})
</script>

<template>
  <List ref="list" :shape="ListShape.Flush" :style="style">
    <GameRow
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
      :missing="missingOf(g, library.folders)"
      :resume="g.id === resumeId"
      @open="emit('details', g)"
      @play="g.id === resumeId ? emit('resume', g) : emit('play', g)"
      @mouseenter="emit('foreground', g)"
      @focusin="emit('foreground', g)"
    />
  </List>
</template>
