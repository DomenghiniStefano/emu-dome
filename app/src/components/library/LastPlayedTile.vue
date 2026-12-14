<script setup lang="ts">
// The game played last, as the first tile of the computer's grid when the order is «Ultima partita»
// (#223, replacing «Continua a giocare» there): two columns wide, its cover on the left (the
// console badge only, the title is written once, in the panel) and on the right a panel with the
// eyebrow, the title, the console, the time played and when, then «Riprendi» (the view's one
// amber action; «Gioca» with nothing saved) and «Salvataggi» right under the details, the panel
// as tall as its content (no empty band down to the cover's foot). The grid's steps know it as the
// wide first game (coverGridNav.ts `wideStep`): `cover`, `play` (Riprendi), `more` (Salvataggi).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, Save } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverStackLayer, coverStackVariants } from '@/components/cover/variants'
import type { LibraryGame } from '@/emu'
import type { ResumePoint } from '@/lib/gameDetails'
import { lastPlayedLabel, playTimeLabel } from '@/i18n/labels'

const props = withDefaults(
  defineProps<{
    game: LibraryGame
    /** Where «Riprendi» picks up; none yet while it is read. */
    point?: ResumePoint
    /** Its family's regional versions (#102), as on any tile. */
    versions?: number
  }>(),
  { point: undefined, versions: 0 },
)
const emit = defineEmits<{ details: []; resume: []; openSaves: [] }>()

const { t } = useI18n()
const off = computed(() => !props.game.available)
</script>

<template>
  <div class="col-span-2 grid min-w-0 grid-cols-2 gap-12" :data-game="game.id">
    <div
      class="group/frame relative self-start rounded-card shadow-card outline-ring outline-offset-ring outline-transparent transition-[outline-color] hover:outline-focus-ring focus-within:outline-focus-ring"
      @contextmenu.prevent="emit('details')"
    >
      <template v-if="versions > 1">
        <div :class="coverStackVariants({ layer: CoverStackLayer.Far })" aria-hidden="true"></div>
        <div :class="coverStackVariants({ layer: CoverStackLayer.Near })" aria-hidden="true"></div>
      </template>
      <GameCover :game="game" :versions="versions" :missing="off" :title="false" />
      <Button
        :variant="ButtonVariant.Bare"
        :size="ButtonSize.Area"
        class="focus-ring-none absolute inset-0 rounded-card"
        data-cover-part="cover"
        :aria-label="t('library.openDetails', { title: game.title })"
        @click="emit('details')"
      ></Button>
    </div>
    <Card
      class="min-w-0 flex-col gap-8 self-start overflow-hidden"
      :class="{ 'opacity-missing-label': off }"
    >
      <div class="text-overline text-ink-muted uppercase">
        {{ t('library.sort.last_played') }}
      </div>
      <div class="flex min-w-0 flex-col gap-2">
        <div class="line-clamp-3 text-heading font-semibold wrap-anywhere">{{ game.title }}</div>
        <div class="text-caption text-ink-muted">{{ t(`console.${game.console}`) }}</div>
      </div>
      <dl class="m-0 flex flex-col gap-2 text-caption">
        <div class="flex justify-between gap-8">
          <dt class="text-ink-muted">{{ t('library.sort.play_time') }}</dt>
          <dd class="m-0 tabular-nums">{{ playTimeLabel(game.playTimeSecs) }}</dd>
        </div>
        <div class="flex justify-between gap-8">
          <dt class="text-ink-muted">{{ t('library.lastGame.when') }}</dt>
          <dd class="m-0 tabular-nums">{{ lastPlayedLabel(game.lastPlayed ?? 0) }}</dd>
        </div>
      </dl>
      <div class="flex flex-col gap-6">
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Compact"
          class="w-full"
          data-cover-part="play"
          :aria-disabled="off || undefined"
          :icon="Play"
          icon-filled
          @click="emit('resume')"
        >
          {{ t(point?.none ? 'library.hero.play' : 'library.hero.resume') }}
        </Button>
        <Button
          :size="ButtonSize.Compact"
          class="w-full"
          data-cover-part="more"
          :icon="Save"
          @click="emit('openSaves')"
        >
          {{ t('shell.saves') }}
        </Button>
      </div>
    </Card>
  </div>
</template>
