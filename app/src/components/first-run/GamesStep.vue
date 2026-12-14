<script setup lang="ts">
// S02 Games: the library folders (`library.folders`) and the scan in the same step, with the
// games found per console. Files can be chosen too (each joins the library on its own): where
// Android refuses a folder (Download), its files can still be chosen.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FilePlus, Folder, FolderPlus, X } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Progress } from '@/design-system-legacy/components/progress'
import { StatTile } from '@/design-system-legacy/components/stat-tile'
import { emu } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { useAddGames } from '@/composables/useAddGames'
import { consoleCounts, countByConsole } from '@/lib/consoleCounts'
import { library } from '@/lib/library'
import { showsSearch } from './library'
import StepLayout from './StepLayout.vue'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

const { t } = useI18n()
const streamer = useStreamerMode()
const failWith = useErrorSink()

/** The picker open (a folder or files) and the folder being removed: their buttons turn. */
const { busy, addFolder, addFiles } = useAddGames()
const removing = ref<string | null>(null)

async function removeFolder(path: string) {
  if (removing.value !== null) return
  removing.value = path
  try {
    await emu.library.removeFolder(path)
  } catch (e) {
    failWith(e)
  } finally {
    removing.value = null
  }
}

const tiles = computed(() => consoleCounts(countByConsole(library.games)))
const found = computed(() => library.progress?.found ?? 0)
</script>

<template>
  <StepLayout wide>
    <Heading as="h1" :variant="HeadingVariant.Display">{{ t('firstRun.games.title') }}</Heading>
    <p class="m-legacy-0 text-legacy-lead text-legacy-ink-muted">{{ t('firstRun.games.lead') }}</p>
    <Card
      v-if="library.folders.length"
      as="ul"
      :variant="CardVariant.List"
      class="divide-y divide-legacy-line"
      :aria-label="t('firstRun.games.folders')"
    >
      <li
        v-for="f in library.folders"
        :key="f.path"
        class="flex items-center gap-legacy-8 px-legacy-12 py-legacy-8 text-legacy-ink-muted"
      >
        <Folder :size="16" :stroke-width="1.75" aria-hidden="true" />
        <span class="min-w-legacy-0 flex-1 truncate text-legacy-ink">{{
          streamer.folder(f.name ?? t('library.folderUnnamed'))
        }}</span>
        <!-- Repeated on every folder: the icon alone (#104), «Rimuovi» its tooltip. -->
        <Button
          :variant="ButtonVariant.GhostRegular"
          :size="ButtonSize.IconRow"
          :icon="X"
          :label="
            t('firstRun.games.removeFolder', {
              path: streamer.folder(f.name ?? t('library.folderUnnamed')),
            })
          "
          :title="t('firstRun.games.remove')"
          :loading="removing === f.path"
          @click="removeFolder(f.path)"
        />
      </li>
    </Card>
    <div class="flex flex-wrap gap-legacy-8">
      <Button
        :size="ButtonSize.Tall"
        :icon="FolderPlus"
        :loading="busy?.kind === 'folder'"
        :data-nav-initial="library.folders.length ? undefined : ''"
        @click="addFolder"
      >
        {{ t('firstRun.games.add') }}
      </Button>
      <Button
        :size="ButtonSize.Tall"
        :icon="FilePlus"
        :loading="busy?.kind === 'files'"
        @click="addFiles"
      >
        {{ t('firstRun.games.addFiles') }}
      </Button>
    </div>
    <template v-if="showsSearch(library)">
      <!-- What runs, in words, from the moment the picker closed: the bar alone says little. -->
      <p v-if="library.scanning" class="m-legacy-0 font-legacy-medium" role="status">
        {{ t('library.scan.title') }}
      </p>
      <Progress :value="library.scanning ? null : 100" :label="t('firstRun.games.progress')" />
      <p v-if="library.scanning" class="m-legacy-0 text-legacy-ink-muted tabular-nums">
        {{ t('library.scan.found', { found }, found) }}
      </p>
      <div class="grid grid-cols-4 gap-legacy-8 touch:grid-cols-2">
        <StatTile v-for="tile in tiles" :key="tile.id" :value="tile.count" :label="t(tile.label)" />
      </div>
      <p v-if="library.scanning" class="m-legacy-0 text-legacy-ink-muted">
        {{ t('firstRun.games.background') }}
      </p>
    </template>
  </StepLayout>
</template>
