<script setup lang="ts">
// The details' «File» › «Su Google Drive» (#190; not in the r03 frames, kept: a List of one ListItem): whether the game file is on Drive too, from
// the games list the Cloud section shares (`ensureGames`: the last read, one running, or a new
// one when older than 5 minutes), with its action: «Carica», «Scarica» (the file is not on this
// device any more) or «Rimuovi da Google Drive» (useGameFileActions, the same as the Cloud section's:
// a toast at every end). While its file moves, the same bar and «Annulla» as the Cloud row, from
// the file's own progress; before that the button turns. While the list is read, its words; when
// the read failed, the way to Cloud. Shown only while signed in.
import { computed, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight, CloudCheck, Cloud, CloudDownload, CloudUpload, Trash2, X } from '@lucide/vue'
import type { CloudGame, LibraryGame } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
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
    <List>
      <ListItem
        as="div"
        :icon="onDrive ? CloudCheck : Cloud"
        :title="
          cloud.gamesLoaded
            ? t(onDrive ? 'details.drive.onDrive' : 'details.drive.notOnDrive')
            : cloud.gamesLoading
              ? t('cloud.games.loading')
              : t('details.drive.unknown')
        "
        :sub="
          cloud.gamesLoaded && devices.length
            ? t('details.drive.devices', { devices: devices.join(', ') })
            : undefined
        "
      >
        <template #trail>
          <Progress
            v-if="transfer && transfer.share !== null"
            :value="transfer.share"
            :label="game.title"
          />
          <Button
            v-if="transfer?.stoppable"
            :size="ButtonSize.Small"
            :icon="X"
            @click="files.cancel(game.id)"
          >
            {{ t('cloud.transfer.cancel') }}
          </Button>
          <Button
            v-else-if="action"
            :size="ButtonSize.Small"
            :icon="ACTION[action].icon"
            :busy="busy && !transfer"
            @click="act(action)"
          >
            {{ t(ACTION[action].words) }}
          </Button>
          <Button
            v-else-if="!cloud.gamesLoading"
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="ChevronRight"
            :label="t('details.cloud.openCloud')"
            @click="emit('cloud')"
          />
        </template>
      </ListItem>
    </List>
  </LabelledBlock>
</template>
