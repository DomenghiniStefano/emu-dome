<script setup lang="ts">
// S02 Games (Screens r01-s02): the library folders (`library.folders`), each with its games and
// «Togli», and the scan in the same step, with the games found per console. Files can be chosen
// too (each joins the library on its own): where Android refuses a folder (Download), its files
// can still be chosen.
import { computed, ref, watch } from 'vue'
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
import { focusAfterRemoval, gamesIn, showsSearch, stepTiles } from './library'

const props = defineProps<{ phone: boolean }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const failWith = useErrorSink()

/** The picker open (a folder or files) and the folder being removed: their buttons turn. */
const { busy, addFolder, addFiles } = useAddGames()
const removing = ref<string | null>(null)
/** The removed row's place, until the list without it is drawn: its X held the focus. */
const refocus = ref<number | null>(null)
const list = ref<{ $el: HTMLElement } | null>(null)
const add = ref<{ $el: HTMLElement } | null>(null)

async function removeFolder(path: string) {
  if (removing.value !== null) return
  removing.value = path
  refocus.value = folders.value.findIndex(f => f.path === path)
  try {
    await emu.library.removeFolder(path)
  } catch (e) {
    refocus.value = null
    failWith(e)
  } finally {
    removing.value = null
  }
}

// The row goes with the focused X: the focus moves to the next row's X, else the previous one's,
// else «Aggiungi una cartella…» (brief item 13), once the list without it is drawn.
watch(
  () => library.folders.length,
  () => {
    if (refocus.value === null) return
    const xs = [...(list.value?.$el.querySelectorAll<HTMLElement>('[data-slot="ed-btn"]') ?? [])]
    const at = focusAfterRemoval(refocus.value, xs.length)
    refocus.value = null
    ;(at < 0 ? add.value?.$el : xs[at])?.focus()
  },
  { flush: 'post' },
)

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
const searchLabel = computed(() =>
  library.scanning ? t('library.scan.title') : t('firstRun.games.done'),
)
/** The scan started or ended since the step opened: nothing is said at mount (brief item 32). */
const scanned = ref(false)
watch(
  () => library.scanning,
  () => (scanned.value = true),
)
/** The live region's words: the scan running, then its end with the count (not every count). */
const announced = computed(() => {
  if (!scanned.value) return ''
  if (library.scanning) return searchLabel.value
  return `${searchLabel.value}: ${t('library.scan.found', { found: found.value }, found.value)}`
})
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
  <List v-if="folders.length" ref="list" :aria-label="t('firstRun.games.folders')">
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
      ref="add"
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
  <!-- The scan said aloud (Progress has no live region): always in the page, empty until there is
       something to say, so its first message is announced (brief item 45). -->
  <p role="status" class="sr-only">{{ announced }}</p>
  <template v-if="showsSearch(library)">
    <!-- What runs, in words, from the moment the picker closed: the bar alone says little. -->
    <Progress
      :label="searchLabel"
      :value="library.scanning ? null : 100"
      :detail="t('library.scan.found', { found }, found)"
      :outcome="library.scanning ? ProgressOutcome.Running : ProgressOutcome.Done"
    />
    <StatTiles class="grid-cols-4 tv:grid-cols-4">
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
