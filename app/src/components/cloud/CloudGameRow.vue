<script setup lang="ts">
// One game of the Cloud section's games (#190): cover, title, «console · size · where» (only
// here, also on Google Drive, from the devices whose library has it…), a conflict of its saves
// when there is one, and its action. The action the view is for (Carica in «Questo dispositivo»,
// Scarica in «Su cloud») has its words; «Rimuovi da Drive» of a game in both places is its icon
// alone, the words as its name and tooltip (#104). On the phone each is the touch minimum high
// (Tool with its words, IconRow alone). While its game file moves the action turns
// into «Annulla» (stops it, nothing left half copied), and a bar shows how far it went: both
// follow the file's own progress (`cloud.transfers`), from its first progress to its end, so
// nothing else running meanwhile (a push, a sync) and no visit elsewhere changes them. Until the
// file starts moving, and for «Rimuovi da Drive», the turning button says it.
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { CloudDownload, CloudUpload, Trash2, X } from '@lucide/vue'
import type { CloudGame } from '@/emu'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system/components/badge'
import { Button, ButtonSize } from '@/design-system/components/button'
import { Progress } from '@/design-system/components/progress'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import { coverOf, transferShare, type GameAction } from './cloud'
import { needsAction, placeNote, rowAction, type CloudPlace } from './cloudGames'
import { cloud } from './cloudState'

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
/** The view's own action: with its words (Carica / Scarica). */
const main = computed(() => needsAction(props.game, props.place))
const where = computed(() =>
  t(`cloud.games.note.${placeNote(props.game, props.place)}`, {
    devices: props.game.devices.join(', '),
  }),
)
/** Its game file going up or down, null when none is. */
const transfer = computed(() => cloud.transfers[props.game.id] ?? null)
const share = computed(() => transferShare(transfer.value))
/** Its game file is moving and can be stopped. */
const stoppable = computed(() => transfer.value?.cancellable ?? false)
/** Its action runs and no file shows it yet. */
const turning = computed(() => props.busy && transfer.value === null)
</script>

<template>
  <div class="flex items-center gap-8 px-12 py-6 not-first:border-t not-first:border-line">
    <GameCover
      class="flex-none"
      :game="cover"
      :size="CoverSize.Thumb"
      :badge="false"
      :title="false"
      :missing="!game.here"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <span class="font-medium wrap-anywhere">{{ game.title }}</span>
      <span class="text-caption text-ink-muted tabular-nums wrap-anywhere">{{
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
        class="w-progress max-w-full"
        :value="share"
        :label="game.title"
      />
    </div>
    <Button
      v-if="stoppable"
      class="flex-none"
      :size="ButtonSize.Tool"
      :icon="X"
      @click="emit('cancel')"
    >
      {{ t('cloud.transfer.cancel') }}
    </Button>
    <Button
      v-else-if="action && main"
      class="flex-none"
      :size="ButtonSize.Tool"
      :icon="ACTION_ICON[action]"
      :loading="turning"
      @click="emit('act', action)"
    >
      {{ t(`cloud.games.${action}`) }}
    </Button>
    <Button
      v-else-if="action"
      class="flex-none"
      :size="ButtonSize.IconRow"
      :icon="ACTION_ICON[action]"
      :label="t(`cloud.games.${action}`)"
      :loading="turning"
      @click="emit('act', action)"
    />
  </div>
</template>
