<script setup lang="ts">
// The details' «Informazioni» › «Su Google Drive» (#190): whether the game file is on Drive too,
// from the Cloud section's list as it is (`cloud.games`, read-only here: the details never read
// Drive for it), with its action: «Carica», «Scarica» (the file is not on this device any more)
// or «Rimuovi da Drive», the button turning from the press until its answer, which replaces the
// game's row in the shared list, and a toast saying how it went (`userAction`). Before the list
// was read in this run, the way to Cloud. Shown only while signed in.
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, CloudCheck, Cloud, CloudDownload, CloudUpload, Trash2 } from '@lucide/vue'
import { emu, type CloudGame, type LibraryGame } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { applyGame, cloud, userAction } from '@/components/cloud/cloudState'
import { gameAction, type GameAction } from '@/components/cloud/cloud'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** The Cloud section: the list of the games on Drive is read there. */
  cloud: []
}>()

const { t } = useI18n()
const toasts = useToasts()

const signedIn = computed(() => cloud.status?.signedIn ?? false)
const row = computed<CloudGame | null>(() =>
  cloud.gamesLoaded ? (cloud.games.find(g => g.id === props.game.id) ?? null) : null,
)
/** The list was read and does not have the game: it is not on Drive. */
const onDrive = computed(() => row.value?.onDrive ?? false)
const action = computed<GameAction | null>(() =>
  row.value ? gameAction(row.value) : cloud.gamesLoaded ? 'upload' : null,
)
const devices = computed(() => row.value?.devices ?? [])

const ACTION = {
  upload: { icon: CloudUpload, words: 'cloud.games.upload', done: 'cloud.games.uploaded' },
  download: { icon: CloudDownload, words: 'cloud.games.download', done: 'cloud.games.downloaded' },
  remove: { icon: Trash2, words: 'cloud.games.remove', done: 'cloud.games.removed' },
} as const

const busy = ref(false)
async function act(a: GameAction) {
  if (busy.value) return
  busy.value = true
  const run = { upload: emu.cloud.upload, download: emu.cloud.download, remove: emu.cloud.remove }
  try {
    const done = await userAction(async () => applyGame(await run[a](props.game.id)))
    if (done) toasts.notify(t(ACTION[a].done, { title: props.game.title }))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <LabelledBlock v-if="signedIn" :title="t('details.drive.title')">
    <Card class="flex-row items-center gap-10">
      <span
        :class="[
          'flex size-control flex-none items-center justify-center rounded-control',
          onDrive ? 'bg-success-soft text-success' : 'bg-surface-raised text-ink-muted',
        ]"
        aria-hidden="true"
      >
        <component :is="onDrive ? CloudCheck : Cloud" :size="16" :stroke-width="1.75" />
      </span>
      <div class="flex min-w-0 flex-1 flex-col">
        <template v-if="cloud.gamesLoaded">
          <span class="font-medium">
            {{ t(onDrive ? 'details.drive.onDrive' : 'details.drive.notOnDrive') }}
          </span>
          <span v-if="devices.length" class="text-caption text-ink-muted">
            {{ t('details.drive.devices', { devices: devices.join(', ') }) }}
          </span>
        </template>
        <span v-else class="text-ink-muted">{{ t('details.drive.unknown') }}</span>
      </div>
      <Button
        v-if="action"
        :size="ButtonSize.CardAction"
        :icon="ACTION[action].icon"
        :loading="busy"
        class="flex-none"
        @click="act(action)"
      >
        {{ t(ACTION[action].words) }}
      </Button>
      <Button
        v-else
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
