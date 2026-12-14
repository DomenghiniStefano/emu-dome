<script setup lang="ts">
// «Informazioni» › «File del gioco»: where the file is on this device and its size (an Android
// document by its display name and the folder it was picked from, with «Copia il percorso» for
// its URI, #239; never the raw `content://`), then the play
// time (once played: every device's total, then each device's share, #185), region, version, game code, the identity (SHA-1, or the title ID of a 3DS
// game) and the emulation engine.
import { computed, ref, watch } from 'vue'
import { Copy } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { useToasts } from '@/composables/useToasts'
import { emu, type LibraryGame, type SettingDevice } from '@/emu'
import { playTimeLabel, sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import DetailsAction from './DetailsAction.vue'
import DetailsCard from './DetailsCard.vue'
import { deviceLine, documentFolder, gameFacts, isDocument, playFacts } from './gameFiles'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

const props = defineProps<{ game: LibraryGame; device?: SettingDevice | null }>()

const { t } = useI18n()
const streamer = useStreamerMode()
const toasts = useToasts()

const onDevice = computed(() => deviceLine(props.device, t))
const facts = computed(() => [
  ...playFacts(props.game, t, secs => playTimeLabel(secs, true)),
  ...gameFacts(props.game, t),
])

const isDoc = computed(() => isDocument(props.game))
const folder = computed(() =>
  documentFolder(props.game, library.folders, t('library.folderUnnamed')),
)

/** The document's display name as the provider tells it; the game's title until it answers (or
 * when it cannot). */
const documentName = ref('')
watch(
  () => props.game.path,
  async path => {
    documentName.value = props.game.title
    if (!isDocument(props.game)) return
    try {
      const name = await emu.gameFileTitle(path)
      // Rule 7: the details moved to another game meanwhile.
      if (name && props.game.path === path) documentName.value = name
    } catch {
      // Deliberate: the title already shown stands in for a name the provider did not give.
    }
  },
  { immediate: true },
)

/** «Copia il percorso»: the document's URI, for whoever needs it. */
async function copyPath() {
  try {
    await navigator.clipboard.writeText(props.game.path)
    toasts.notify(t('details.files.pathCopied'))
  } catch (e) {
    toasts.failWith(e)
  }
}
</script>

<template>
  <DetailsCard class="gap-legacy-10">
    <Heading as="h2" :variant="HeadingVariant.Overline">{{ t('details.files.fileTitle') }}</Heading>
    <div class="flex flex-col gap-legacy-2">
      <span class="font-legacy-medium">{{ onDevice }}</span>
      <span class="text-legacy-caption break-all text-legacy-ink-muted">
        {{ isDoc ? documentName : streamer.path(game.path) }} · {{ sizeLabel(game.size) }}
      </span>
      <span
        v-if="isDoc && folder !== null && !streamer.on.value"
        class="text-legacy-caption break-all text-legacy-ink-muted"
      >
        {{ t('details.files.folder', { name: folder }) }}
      </span>
      <DetailsAction
        v-if="isDoc && !streamer.on.value"
        class="mt-legacy-4 self-start"
        :icon="Copy"
        @click="copyPath"
      >
        {{ t('details.files.copyPath') }}
      </DetailsAction>
    </div>
    <dl
      class="m-legacy-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-legacy-12 gap-y-legacy-2 text-legacy-caption text-legacy-ink-muted"
    >
      <template v-for="f in facts" :key="f.label">
        <dt>{{ f.label }}</dt>
        <!-- The identity in the system's monospace. -->
        <dd class="m-legacy-0" :class="f.mono && 'font-legacy-mono break-all'">
          {{ f.value }}
        </dd>
      </template>
    </dl>
  </DetailsCard>
</template>
