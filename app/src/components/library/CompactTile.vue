<script setup lang="ts">
// One game of the phone's compact grid (#29, `library.view` «Griglia» on the phone, mockup
// «Libreria sul telefono» B): the cover without its title (the ROM icon larger, the console's
// short name and «N versioni» on it, a deck behind a family of regional versions, #102), the
// title and when it was played under it. A tap on the cover (a right click too) opens the game's
// details (L04). Every tile has its play button in the cover's corner, the list's glyph
// (ButtonVariant.Glyph, owner 2026-12-02: the triangle in accent, no box, 44 to the touch): «Riprendi» (from the newest save) on the game played last when it has a save
// to pick up from, «Gioca» on the others. A game that is not reachable (E01) is faded, and its
// button says why it cannot start.
//
// Focusable parts for the windowed grid (`data-cover-part`, coverGridNav.ts `listStep`, the
// list's steps): the cover, and its play button.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize, CoverStackLayer, coverStackVariants } from '@/components/cover/variants'
import type { LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import { COVER_OF } from './useLibraryFocus'

const props = withDefaults(
  defineProps<{
    game: LibraryGame
    /** This tile carries the view's «Riprendi». */
    resume?: boolean
    /** Its family's regional versions (#102): from 2, a deck behind it and the «N versioni» tag. */
    versions?: number
  }>(),
  { resume: false, versions: 0 },
)
const emit = defineEmits<{ details: []; play: []; resume: [] }>()

const { t } = useI18n()

const off = computed(() => !props.game.available)
const meta = computed(() => gamePlayedLabel(props.game))
</script>

<template>
  <div class="flex min-w-legacy-0 flex-col gap-legacy-4" :data-game="game.id">
    <div
      class="relative rounded-legacy-card shadow-legacy-card"
      @contextmenu.prevent="emit('details')"
    >
      <template v-if="versions > 1">
        <div :class="coverStackVariants({ layer: CoverStackLayer.Far })" aria-hidden="true"></div>
        <div :class="coverStackVariants({ layer: CoverStackLayer.Near })" aria-hidden="true"></div>
      </template>
      <GameCover
        :game="game"
        :size="CoverSize.Compact"
        :title="false"
        :versions="versions"
        :missing="off"
      />
      <Button
        :variant="ButtonVariant.Bare"
        :size="ButtonSize.Area"
        class="absolute inset-legacy-0 rounded-legacy-card"
        v-bind="{ [COVER_OF]: game.id }"
        data-cover-part="cover"
        :aria-label="t('library.openDetails', { title: game.title })"
        @click="emit('details')"
      ></Button>
      <Button
        :variant="ButtonVariant.Glyph"
        :size="ButtonSize.Glyph"
        :icon="Play"
        icon-filled
        :label="t(resume ? 'library.hero.resume' : 'library.hero.play')"
        class="absolute right-legacy-6 bottom-legacy-6"
        data-cover-part="play"
        :aria-disabled="off || undefined"
        @click="resume ? emit('resume') : emit('play')"
      />
    </div>
    <div class="flex min-w-legacy-0 flex-col" :class="{ 'opacity-legacy-missing-label': off }">
      <div class="truncate text-legacy-label font-legacy-semibold">{{ game.title }}</div>
      <div class="truncate text-legacy-caption text-legacy-ink-muted tabular-nums">{{ meta }}</div>
    </div>
  </div>
</template>
