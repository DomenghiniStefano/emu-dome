<script setup lang="ts">
// One game of the Cloud section's games (#190): cover, title, «console · size · where» (only
// here, also on Google Drive, from the devices whose library has it…), a conflict of its saves
// when there is one, and its action, always with its icon and words (Carica, Scarica, Rimuovi dal
// cloud: a phone has no tooltip to name an icon alone). While its game file moves the action turns
// into «Annulla» (stops it, nothing left half copied), and a bar shows how far it went: both
// follow the file's own progress (`cloud.transfers`), from its first progress to its end, so
// nothing else running meanwhile (a push, a sync) and no visit elsewhere changes them. Until the
// file starts moving, and for «Rimuovi dal cloud», the turning button says it.
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CloudDownload, CloudUpload, Trash2, X } from '@lucide/vue'
import type { CloudGame } from '@/emu'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import { Progress } from '@/design-system-legacy/components/progress'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import { coverOf, type GameAction } from './cloud'
import { placeNote, rowAction, type CloudPlace } from './cloudGames'
import { gameTransfer } from './useGameFileActions'

const props = defineProps<{ game: CloudGame; place: CloudPlace; busy: boolean }>()
const emit = defineEmits<{ act: [GameAction]; cancel: [] }>()
const { t } = useI18n()

const ACTION_ICON: Record<GameAction, Component> = {
  upload: CloudUpload,
  download: CloudDownload,
  remove: Trash2,
}

const own = computed(() => library.games.find(g => g.id === props.game.id))
const cover = computed(() => coverOf(props.game, own.value))
const action = computed(() => rowAction(props.game))
const where = computed(() =>
  t(`cloud.games.note.${placeNote(props.game, props.place)}`, {
    devices: props.game.devices.join(', '),
  }),
)
/** Its game file going up or down, null when none is. */
const transfer = computed(() => gameTransfer(props.game.id))
const share = computed(() => transfer.value?.share ?? null)
/** Its game file is moving and can be stopped. */
const stoppable = computed(() => transfer.value?.stoppable ?? false)
/** Its action runs and no file shows it yet. */
const turning = computed(() => props.busy && transfer.value === null)
</script>

<template>
  <div
    class="flex items-center gap-legacy-8 px-legacy-12 py-legacy-6 not-first:border-t not-first:border-legacy-line"
  >
    <GameCover
      class="flex-none"
      :game="cover"
      :size="CoverSize.Thumb"
      :badge="false"
      :title="false"
      :missing="!game.here"
    />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
      <span class="font-legacy-medium wrap-anywhere">{{ game.title }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted tabular-nums wrap-anywhere">{{
        t('cloud.games.meta', {
          console: t(`consoleShort.${game.console}`),
          size: sizeLabel(game.size),
          where,
        })
      }}</span>
      <Badge
        v-if="game.state === 'conflict'"
        class="self-start"
        :variant="BadgeVariant.Warning"
        :size="BadgeSize.Pill"
      >
        {{ t('cloud.games.conflict') }}
      </Badge>
      <Progress
        v-if="share !== null"
        class="w-legacy-progress max-w-full"
        :value="share"
        :label="game.title"
      />
    </div>
    <Button
      v-if="stoppable"
      class="flex-none"
      :size="ButtonSize.RowTool"
      :icon="X"
      @click="emit('cancel')"
    >
      {{ t('cloud.transfer.cancel') }}
    </Button>
    <Button
      v-else-if="action"
      class="flex-none"
      :size="ButtonSize.RowTool"
      :icon="ACTION_ICON[action]"
      :loading="turning"
      @click="emit('act', action)"
    >
      {{ t(`cloud.games.${action}`) }}
    </Button>
  </div>
</template>
