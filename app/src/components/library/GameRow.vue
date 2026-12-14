<script setup lang="ts">
// One game of the library's list (#29, the phone's default view, mockup «Libreria sul telefono»
// A): a small cover, the title on one line, the console's short name, «N versioni» for a family
// of regional versions (#102) and when it was played, then its play button at the right, the
// glyph alone (ButtonVariant.Glyph, owner 2026-12-02: the triangle in accent, no box, the same on
// every row and on the compact grid's tiles; no taller than the text, 44 to the touch):
// «Riprendi» (from the newest save) on the game played last when it has a save to pick up from,
// «Gioca» on the others, the words its name and tooltip. A tap on the row (a right click too) opens the game's details (L04).
// A game that is not reachable (E01) is faded, and its button says why it cannot start.
//
// The row's click area lies under its content (which lets the taps through) and under the button,
// so the controller moves between the row and its button (`data-cover-part`, coverGridNav.ts
// `listStep`) as the windowed list expects.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play } from '@lucide/vue'
import { Badge } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import type { LibraryGame } from '@/emu'
import { gamePlayedLabel } from '@/i18n/labels'
import { COVER_OF } from './useLibraryFocus'

const props = withDefaults(
  defineProps<{
    game: LibraryGame
    /** This row carries the view's «Riprendi». */
    resume?: boolean
    /** Its family's regional versions (#102): from 2, the «N versioni» tag. */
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
  <div
    class="relative flex min-w-legacy-0 items-center gap-legacy-12 border-b border-legacy-line py-legacy-8"
    :data-game="game.id"
    @contextmenu.prevent="emit('details')"
  >
    <Button
      :variant="ButtonVariant.Bare"
      :size="ButtonSize.Area"
      class="absolute inset-legacy-0 rounded-none"
      v-bind="{ [COVER_OF]: game.id }"
      data-cover-part="cover"
      :aria-label="t('library.openDetails', { title: game.title })"
      @click="emit('details')"
    ></Button>
    <GameCover
      class="pointer-events-none"
      :game="game"
      :size="CoverSize.ListRow"
      :badge="false"
      :title="false"
      :missing="off"
    />
    <div
      class="pointer-events-none relative flex min-w-legacy-0 flex-1 flex-col gap-legacy-2"
      :class="{ 'opacity-legacy-missing-label': off }"
    >
      <div class="truncate font-legacy-semibold">{{ game.title }}</div>
      <div
        class="flex min-w-legacy-0 items-center gap-legacy-6 text-legacy-caption text-legacy-ink-muted tabular-nums"
      >
        <Badge>{{ t(`consoleShort.${game.console}`) }}</Badge>
        <Badge v-if="versions > 1">{{
          t('library.versions.tag', { n: versions }, versions)
        }}</Badge>
        <span class="min-w-legacy-0 truncate">{{ meta }}</span>
      </div>
    </div>
    <Button
      :variant="ButtonVariant.Glyph"
      :size="ButtonSize.Glyph"
      :icon="Play"
      icon-filled
      :label="t(resume ? 'library.hero.resume' : 'library.hero.play')"
      data-cover-part="play"
      :aria-disabled="off || undefined"
      @click="resume ? emit('resume') : emit('play')"
    />
  </div>
</template>
