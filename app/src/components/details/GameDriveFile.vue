<script setup lang="ts">
// The details' «Informazioni» › «Sul cloud» (#190): whether the game file is on Drive too, from
// the games list the Cloud section shares (`ensureGames`: the last read, one running, or a new
// one when older than 5 minutes), with its action: «Carica», «Scarica» (the file is not on this
// device any more) or «Rimuovi dal cloud» (useGameFileActions, the same as the Cloud section's:
// a toast at every end). While its file moves, the same bar and «Annulla» as the Cloud row, from
// the file's own progress; before that the button turns. While the list is read, its words; when
// the read failed, the way to Cloud. Shown only while signed in.
import { computed, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight, CloudCheck, Cloud, CloudDownload, CloudUpload, Trash2, X } from '@lucide/vue'
import type { CloudGame, LibraryGame } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'
import { Progress } from '@/design-system-legacy/components/progress'
import { cloud, ensureGames, failCloud } from '@/components/cloud/cloudState'
import type { GameAction } from '@/components/cloud/cloud'
import { rowAction } from '@/components/cloud/cloudGames'
import { gameTransfer, useGameFileActions } from '@/components/cloud/useGameFileActions'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** The Cloud section, when the list could not be read here. */
  cloud: []
}>()

const { t } = useI18n()
const files = useGameFileActions()

const signedIn = computed(() => cloud.status?.signedIn ?? false)

/** The shared list, read when it is missing or old (never once per opening of the details). */
async function readList() {
  if (!signedIn.value) return
  try {
    await ensureGames()
  } catch (e) {
    failCloud(e)
  }
}
onMounted(() => void readList())
watch(signedIn, () => void readList())

const row = computed<CloudGame | null>(() =>
  cloud.gamesLoaded ? (cloud.games.find(g => g.id === props.game.id) ?? null) : null,
)
/** The list was read and does not have the game: it is not on Drive. */
const onDrive = computed(() => row.value?.onDrive ?? false)
const action = computed<GameAction | null>(() =>
  row.value ? rowAction(row.value) : cloud.gamesLoaded ? 'upload' : null,
)
const devices = computed(() => row.value?.devices ?? [])

const ACTION = {
  upload: { icon: CloudUpload, words: 'cloud.games.upload' },
  download: { icon: CloudDownload, words: 'cloud.games.download' },
  remove: { icon: Trash2, words: 'cloud.games.remove' },
} as const

const busy = computed(() => files.busy(props.game.id))
const transfer = computed(() => gameTransfer(props.game.id))
const act = (a: GameAction) => files.act(props.game.id, props.game.title, a)
</script>

<template>
  <LabelledBlock v-if="signedIn" :title="t('details.drive.title')">
    <Card class="flex-row items-center gap-legacy-10">
      <span
        :class="[
          'flex size-legacy-control flex-none items-center justify-center rounded-legacy-control',
          onDrive
            ? 'bg-legacy-success-soft text-legacy-success'
            : 'bg-legacy-surface-raised text-legacy-ink-muted',
        ]"
        aria-hidden="true"
      >
        <component :is="onDrive ? CloudCheck : Cloud" :size="16" :stroke-width="1.75" />
      </span>
      <div class="flex min-w-legacy-0 flex-1 flex-col">
        <template v-if="cloud.gamesLoaded">
          <span class="font-legacy-medium">
            {{ t(onDrive ? 'details.drive.onDrive' : 'details.drive.notOnDrive') }}
          </span>
          <span v-if="devices.length" class="text-legacy-caption text-legacy-ink-muted">
            {{ t('details.drive.devices', { devices: devices.join(', ') }) }}
          </span>
        </template>
        <span v-else-if="cloud.gamesLoading" class="text-legacy-ink-muted">
          {{ t('cloud.games.loading') }}
        </span>
        <span v-else class="text-legacy-ink-muted">{{ t('details.drive.unknown') }}</span>
        <Progress
          v-if="transfer && transfer.share !== null"
          class="mt-legacy-4 w-legacy-progress max-w-full"
          :value="transfer.share"
          :label="game.title"
        />
      </div>
      <Button
        v-if="transfer?.stoppable"
        :size="ButtonSize.RowTool"
        :icon="X"
        class="flex-none"
        @click="files.cancel(game.id)"
      >
        {{ t('cloud.transfer.cancel') }}
      </Button>
      <Button
        v-else-if="action"
        :size="ButtonSize.RowTool"
        :icon="ACTION[action].icon"
        :loading="busy && !transfer"
        class="flex-none"
        @click="act(action)"
      >
        {{ t(ACTION[action].words) }}
      </Button>
      <Button
        v-else-if="!cloud.gamesLoading"
        :variant="ButtonVariant.GhostRegular"
        :size="ButtonSize.IconRow"
        :icon="ChevronRight"
        :label="t('details.cloud.openCloud')"
        class="flex-none"
        @click="emit('cloud')"
      />
    </Card>
  </LabelledBlock>
</template>
