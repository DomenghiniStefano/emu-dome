<script setup lang="ts">
// The details' «Informazioni» › «Sul cloud» (#190): whether the game file is on Drive too, from
// the games list the Cloud section shares (`ensureGames`: the last read, one running, or a new
// one when older than 5 minutes), with its action: «Carica», «Scarica» (the file is not on this
// device any more) or «Rimuovi da Drive», the button turning from the press until its answer,
// which replaces the game's row in the shared list (`applyGame`), and a toast when it happened
// (`userAction` tells a failure). While the list is read, its words; when the read failed, the
// way to Cloud. Shown only while signed in.
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, CloudCheck, Cloud, CloudDownload, CloudUpload, Trash2 } from '@lucide/vue'
import { emu, type CloudGame, type GameId, type LibraryGame } from '@/emu'
import { useToasts } from '@/composables/useToasts'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { applyGame, cloud, ensureGames, failCloud, userAction } from '@/components/cloud/cloudState'
import type { GameAction } from '@/components/cloud/cloud'
import { rowAction } from '@/components/cloud/cloudGames'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** The Cloud section, when the list could not be read here. */
  cloud: []
}>()

const { t } = useI18n()
const toasts = useToasts()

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
  upload: { icon: CloudUpload, words: 'cloud.games.upload', done: 'cloud.games.uploaded' },
  download: { icon: CloudDownload, words: 'cloud.games.download', done: 'cloud.games.downloaded' },
  remove: { icon: Trash2, words: 'cloud.games.remove', done: 'cloud.games.removed' },
} as const

/** Whether the answer says the action happened (a stopped transfer answers the row unchanged). */
function happened(a: GameAction, after: CloudGame | null): boolean {
  if (a === 'upload') return after?.onDrive ?? false
  if (a === 'download') return after?.here ?? false
  return !(after?.onDrive ?? false)
}

const RUN: Record<GameAction, (id: GameId) => Promise<CloudGame | null>> = {
  upload: id => emu.cloud.upload(id),
  download: id => emu.cloud.download(id),
  remove: id => emu.cloud.remove(id),
}

const busy = ref(false)
async function act(a: GameAction) {
  if (busy.value) return
  busy.value = true
  const id = props.game.id
  try {
    const answer: { row: CloudGame | null } = { row: null }
    const done = await userAction(async () => {
      answer.row = await RUN[a](id)
      applyGame(id, answer.row)
    })
    if (done && happened(a, answer.row))
      toasts.notify(t(ACTION[a].done, { title: props.game.title }))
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
        <span v-else-if="cloud.gamesLoading" class="text-ink-muted">
          {{ t('cloud.games.loading') }}
        </span>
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
