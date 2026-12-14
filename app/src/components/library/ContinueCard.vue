<script setup lang="ts">
// One game of «Continua a giocare»: the newest quick save's picture (or the game's colour), the
// title and when it was played, «Riprendi» (or «Gioca» with nothing saved) and «Salvataggi»,
// and where «Riprendi» picks up. The first card's «Riprendi» is the view's main action.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, Save } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardPad } from '@/design-system-legacy/components/card'
import { cn } from '@/design-system-legacy/lib/cn'
import SaveThumb from '@/components/saves/SaveThumb.vue'
import type { LibraryGame } from '@/emu'
import type { ResumePoint } from '@/lib/gameDetails'
import { lastPlayedLabel, playTimeLabel } from '@/i18n/labels'
import { resumeSource } from './libraryView'

const props = defineProps<{ game: LibraryGame; point?: ResumePoint; main: boolean }>()
const emit = defineEmits<{ resume: []; openSaves: [] }>()

const { t } = useI18n()

const from = computed(() => resumeSource(props.point))
</script>

<template>
  <Card :pad="CardPad.Tight" class="min-w-legacy-0 flex-row gap-legacy-10">
    <!-- 96px is the picture's own width, kept 3:2 at the top of the card (`self-start`: it never
         stretches to the card's height); a game that is not reachable fades it to 45%
         (design: `disabled` is 40%). -->
    <SaveThumb
      :src="point?.thumbUrl"
      crop
      :class="
        cn(
          'aspect-3/2 w-legacy-continue-thumb flex-none self-start rounded-legacy-control',
          !game.available && 'opacity-legacy-missing',
        )
      "
      :style="{ background: game.colour }"
    />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-4">
      <div class="line-clamp-2 font-legacy-semibold wrap-anywhere">{{ game.title }}</div>
      <div class="text-legacy-caption text-legacy-ink-muted tabular-nums">
        {{
          t('library.continue.meta', {
            console: t(`consoleShort.${game.console}`),
            time: playTimeLabel(game.playTimeSecs),
            when: lastPlayedLabel(game.lastPlayed ?? 0),
          })
        }}
      </div>
      <div class="mt-auto flex flex-wrap gap-legacy-6">
        <Button
          :variant="main ? ButtonVariant.Primary : ButtonVariant.Soft"
          :size="ButtonSize.Compact"
          :data-nav-initial="main ? '' : undefined"
          :disabled="!game.available"
          :icon="Play"
          icon-filled
          @click="emit('resume')"
        >
          {{ t(point?.none ? 'library.hero.play' : 'library.hero.resume') }}
        </Button>
        <Button :size="ButtonSize.Compact" :icon="Save" @click="emit('openSaves')">
          {{ t('shell.saves') }}
        </Button>
      </div>
      <div v-if="from" class="text-legacy-fine text-legacy-ink-faint">
        {{ t(from.key, from.params ?? {}) }}
      </div>
    </div>
  </Card>
</template>
