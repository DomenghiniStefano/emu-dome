<script setup lang="ts">
// V02, one game's saves: its cover, title and what it has saved, «Dettagli del gioco»; then the
// in-game save («Esporta…»), the quick saves as slot tiles, and the in-game save's backups
// («Ripristina»; E04's note when an unreadable in-game save was set aside).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Info, Share } from '@lucide/vue'
import type { GameSaves, LibraryGame, QuickSave } from '@/emu'
import { saveWhenLabel, sizeLabel } from '@/i18n/labels'
import { Button } from '@/design-system-legacy/components/button'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import SlotTile from './SlotTile.vue'
import SaveBackups from './SaveBackups.vue'
import SaveWarning from './SaveWarning.vue'
import { useSlotName } from './useSlotName'
import { Heading } from '@/design-system-legacy/components/heading'
import { Card, CardPad } from '@/design-system-legacy/components/card'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'

const props = defineProps<{
  game: LibraryGame
  saves: GameSaves
  /** What the game has saved, as the list says it. */
  detail: string
  /** The in-game save's export is running: its button turns. */
  exporting?: boolean
  /** The backup being restored (its name): its button turns. */
  restoring?: string | null
}>()
const emit = defineEmits<{
  openDetails: []
  exportInGame: []
  /** «Gioca da qui» on a quick save. */
  play: [slot: number]
  /** «…» on a quick save: its details (V03). */
  more: [quick: QuickSave, event: Event]
  restore: [name: string]
}>()

const { t } = useI18n()
const slotName = useSlotName()

const inGameLine = computed(() =>
  props.saves.inGame
    ? t('saves.inGameLine', {
        when: saveWhenLabel(props.saves.inGame.modified ?? 0),
        size: sizeLabel(props.saves.inGame.size),
      })
    : t('saves.noInGame'),
)
</script>

<template>
  <section class="flex flex-col gap-legacy-12">
    <!-- On a touch screen the cover and the title keep `hero-text` before «Dettagli del gioco»
         wraps under them (a phone held upright), so the title never breaks a word per line. -->
    <div class="flex flex-wrap items-center gap-legacy-12">
      <div
        class="flex min-w-legacy-0 flex-1 items-center gap-legacy-12 touch:basis-legacy-hero-text"
      >
        <GameCover
          :size="CoverSize.Row"
          class="flex-none"
          :game="game"
          :badge="false"
          :title="false"
        />
        <div class="min-w-legacy-0 flex-1">
          <Heading>{{ game.title }}</Heading>
          <div class="text-legacy-ink-muted tabular-nums">
            {{ t('saves.gameMeta', { console: t(`console.${game.console}`), meta: detail }) }}
          </div>
        </div>
      </div>
      <Button :icon="Info" @click="emit('openDetails')">{{ t('saves.details') }}</Button>
    </div>

    <LabelledBlock title-as="h3" :title="t('saves.inGameTitle')">
      <Card :pad="CardPad.Snug" class="flex-row items-center gap-legacy-8">
        <span class="min-w-legacy-0 flex-1 tabular-nums">{{ inGameLine }}</span>
        <Button
          v-if="saves.inGame"
          :icon="Share"
          :loading="exporting"
          @click="emit('exportInGame')"
        >
          {{ t('saves.export') }}
        </Button>
      </Card>
    </LabelledBlock>

    <LabelledBlock title-as="h3" :title="t('saves.quickTitle')">
      <!-- Each tile: «Gioca da qui» opens the game on that slot, «…» the other actions (V03).
           The date only: a quick save has no play time of its own (design, #37).
           `outdated`: an older version of its core made it (saves.rs, `is_outdated`).
           On the phone upright the tiles share the whole row, however few (no empty half,
           #131); on its side they keep the desktop's columns, several a row, so one tile never
           takes the whole width and runs past the screen's height (#147). -->
      <div
        v-if="saves.quick.length"
        class="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-stat-min),1fr))] gap-legacy-8 touch:grid-cols-[repeat(auto-fit,minmax(var(--spacing-legacy-stat-min),1fr))] touch:landscape:grid-cols-[repeat(auto-fill,minmax(var(--spacing-legacy-stat-min),1fr))]"
      >
        <SlotTile
          v-for="q in saves.quick"
          :key="q.slot"
          :name="slotName(q.slot)"
          :when="q.savedAt !== null ? saveWhenLabel(q.savedAt) : null"
          :thumb-url="q.thumbUrl"
          :outdated="q.outdated"
          :empty="q.savedAt === null"
          @play="emit('play', q.slot)"
          @more="e => emit('more', q, e)"
        />
      </div>
      <p v-else class="m-legacy-0 text-legacy-ink-muted">{{ t('saves.noQuick') }}</p>
    </LabelledBlock>

    <LabelledBlock title-as="h3" :title="t('saves.backupsTitle')">
      <!-- E04: the unreadable in-game save was set aside. -->
      <SaveWarning v-if="saves.broken.length">
        {{ t('saves.brokenNote', { file: saves.broken[0] }) }}
      </SaveWarning>
      <SaveBackups
        v-if="saves.backups.length"
        :backups="saves.backups"
        :restoring="restoring"
        @restore="name => emit('restore', name)"
      />
      <p v-else class="m-legacy-0 text-legacy-ink-muted">{{ t('saves.noBackups') }}</p>
      <p class="m-legacy-0 text-legacy-caption text-legacy-ink-muted">
        {{ t('saves.backupNote') }}
      </p>
    </LabelledBlock>
  </section>
</template>
