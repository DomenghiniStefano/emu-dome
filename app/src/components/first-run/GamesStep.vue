<script setup lang="ts">
// S02 Games (Screens r01-s02): the library folders (`library.folders`), each with its games and
// «Togli», and the scan in the same step, with the games found per console. Files can be chosen
// too (each joins the library on its own): where Android refuses a folder (Download), its files
// can still be chosen.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FilePlus, Folder, FolderPlus, X } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { List, ListItem } from '@/design-system/components/list'
import { Progress, ProgressOutcome } from '@/design-system/components/progress'
import { StatTile, StatTiles } from '@/design-system/components/stat-tile'
import { emu } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { useAddGames } from '@/composables/useAddGames'
import { library } from '@/lib/library'
import { gamesIn, showsSearch, stepTiles } from './library'

const props = defineProps<{ phone: boolean }>()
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

const folders = computed(() =>
  library.folders.map(f => ({
    path: f.path,
    name: streamer.folder(f.name ?? t('library.folderUnnamed')),
    games: gamesIn(library.games, f.path),
  })),
)
const tiles = computed(() => stepTiles(library.games))
/** While the scan runs, what it found so far; once done, the library's games. */
const found = computed(() =>
  library.scanning ? (library.progress?.found ?? 0) : library.games.length,
)
// The picker's buttons: Small on a computer, the touch Medium on the phone (the frames').
const pick = computed(() => (props.phone ? ButtonSize.Medium : ButtonSize.Small))
</script>

<template>
  <p
    data-slot="ed-page__lead"
    class="m-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-pretty text-ink-muted tv:font-book"
  >
    {{ t('firstRun.games.lead') }}
  </p>
  <List v-if="folders.length" :aria-label="t('firstRun.games.folders')">
    <ListItem
      v-for="f in folders"
      :key="f.path"
      as="div"
      :icon="Folder"
      :title="f.name"
      :sub="t('firstRun.games.count', { n: f.games }, f.games)"
    >
      <template #trail>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="X"
          :label="t('firstRun.games.removeFolder', { path: f.name })"
          :busy="removing === f.path"
          @click="removeFolder(f.path)"
        />
      </template>
    </ListItem>
  </List>
  <div class="flex flex-wrap gap-(--d-page-actions-gap)">
    <Button
      :size="pick"
      :icon="FolderPlus"
      :busy="busy?.kind === 'folder'"
      :data-nav-initial="library.folders.length ? undefined : ''"
      @click="addFolder"
    >
      {{ t('firstRun.games.add') }}
    </Button>
    <Button :size="pick" :icon="FilePlus" :busy="busy?.kind === 'files'" @click="addFiles">
      {{ t('firstRun.games.addFiles') }}
    </Button>
  </div>
  <template v-if="showsSearch(library)">
    <!-- What runs, in words, from the moment the picker closed: the bar alone says little. -->
    <Progress
      :label="library.scanning ? t('library.scan.title') : t('firstRun.games.done')"
      :value="library.scanning ? null : 100"
      :detail="t('library.scan.found', { found }, found)"
      :outcome="library.scanning ? ProgressOutcome.Running : ProgressOutcome.Done"
    />
    <StatTiles class="grid-cols-4 touch:grid-cols-2 tv:grid-cols-4">
      <StatTile
        v-for="tile in tiles"
        :key="tile.id"
        :value="String(tile.count)"
        :label="t(tile.label)"
      />
    </StatTiles>
    <FieldNote v-if="library.scanning">{{ t('firstRun.games.background') }}</FieldNote>
  </template>
</template>
