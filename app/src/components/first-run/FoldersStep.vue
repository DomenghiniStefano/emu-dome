<script setup lang="ts">
// Step 1 (S02, a01-120 … a01-128): the game folders, in four states (steps.ts `foldersState`).
// - empty: where the games are; the foot picks a folder;
// - search: «Ricerca in corso» in the folder, the games found counting up (Progress, its Count
//   form, which says the count aloud); «Continua» already works, the search goes on;
// - found: the games found per console (GB e GBC, GBA, DS, 3DS), the folders with «Togli», «Aggiungi
//   una cartella…»;
// - none: the folder with no game EmuDome knows; the foot picks another one.
// Empty and none also offer «Scegli dei file…», quiet: on Android the picker refuses some folders
// (Download), whose games can still be picked one by one.
import { computed, ref, watch } from 'vue'
import { FilePlus, Folder, FolderPlus, X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { useFolderRemoval } from '@/composables/useFolderRemoval'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { List, ListItem } from '@/design-system/components/list'
import { Progress, ProgressForm } from '@/design-system/components/progress'
import { StatTile, StatTiles } from '@/design-system/components/stat-tile'
import { PAGE_LEAD } from '@/design-system/components/section-page/variants'
import { gamesIn, library } from '@/lib/library'
import OnbHead from './OnbHead.vue'
import { stepTiles } from './library'
import type { FoldersState } from './steps'

const props = defineProps<{
  titleId: string
  state: FoldersState
  touch: boolean
  /** The folder picker is open (the add button turns). */
  adding: boolean
  /** The file picker is open («Scegli dei file…» turns). */
  addingFiles: boolean
}>()
const emit = defineEmits<{ add: []; addFiles: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

const list = ref<{ $el: HTMLElement } | null>(null)
const addButton = ref<{ $el: HTMLElement } | null>(null)
const { removing, remove } = useFolderRemoval(
  () => library.folders.map(f => f.path),
  list,
  addButton,
)

const folders = computed(() =>
  library.folders.map(f => ({
    path: f.path,
    name: streamer.folder(f.name ?? t('library.folderUnnamed')),
    games: gamesIn(library.games, f.path),
  })),
)
/** The folder the search or the empty result is about: the last one added. */
const lastFolder = computed(() => folders.value.at(-1)?.name)
/** The one the search is in now (its events name it), else the last one added. */
const searchedFolder = computed(() => {
  const name = library.progress?.folder
  return name ? streamer.folder(name) : lastFolder.value
})
const found = computed(() => library.progress?.found ?? 0)
const tiles = computed(() => stepTiles(library.games))
const games = computed(() => library.games.length)
const title = computed(() => {
  if (props.state === 'found')
    return t('firstRun.games.foundTitle', { n: games.value }, games.value)
  const KEYS = {
    empty: 'firstRun.games.title',
    search: 'firstRun.games.searchTitle',
    none: 'firstRun.games.noneTitle',
  } as const
  return t(KEYS[props.state])
})
/** Said when a search ends (the Progress that counted aloud goes with the search block): the new
 * title, «N giochi trovati» or «Nessun gioco trovato». Empty until then: nothing at the mount. */
const ended = ref('')
watch(
  () => props.state,
  (now, before) => {
    if (before === 'search' && (now === 'found' || now === 'none')) ended.value = title.value
  },
)
/** A folder with only encrypted 3DS games is not «files EmuDome does not know»: the scan tells
 * them apart (`skipped.encrypted`). */
const encrypted = computed(() => {
  const s = library.summary?.skipped
  return !!s && s.encrypted > 0 && s.unrecognised === 0 && s.unavailable === 0
})
// The add button: the touch Medium on the phone, Small on a computer (a01-124, a01-125).
const addSize = computed(() => (props.touch ? ButtonSize.Medium : ButtonSize.Small))
</script>

<template>
  <OnbHead :title-id="titleId" :title="title" :console="t('firstRun.stepOf', { n: 1, total: 3 })">
    <!-- The folder picked is named once the library lists it (the search starts before). -->
    <i18n-t
      v-if="state === 'search' && searchedFolder"
      keypath="firstRun.games.searchIn"
      scope="global"
    >
      <template #folder>
        <b>{{ searchedFolder }}</b>
      </template>
    </i18n-t>
    <template v-else-if="state === 'found'">{{ t('firstRun.games.foundLead') }}</template>
    <template v-else-if="state === 'none'">
      {{
        t(encrypted ? 'firstRun.games.noneEncrypted' : 'firstRun.games.noneLead', {
          folder: lastFolder ?? '',
        })
      }}
    </template>
    <template v-else-if="state === 'empty'">{{ t('firstRun.games.lead') }}</template>
  </OnbHead>

  <div v-if="state === 'empty' || state === 'none'">
    <Button
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="FilePlus"
      :busy="addingFiles"
      @click="emit('addFiles')"
    >
      {{ t('firstRun.games.addFiles') }}
    </Button>
  </div>

  <template v-if="state === 'search'">
    <div data-slot="ed-scan" class="ed-scan cs-scan-testo">
      <Progress
        :form="ProgressForm.Count"
        :label="t('firstRun.games.searchLabel')"
        :detail="t('library.scan.found', { found }, found)"
      />
    </div>
    <p data-slot="ed-page__lead" :class="PAGE_LEAD">{{ t('firstRun.games.searchOn') }}</p>
  </template>

  <StatTiles v-if="state === 'found'" class="cs-stats">
    <StatTile
      v-for="tile in tiles"
      :key="tile.id"
      :value="String(tile.count)"
      :label="t(tile.label)"
    />
  </StatTiles>

  <List
    v-if="state === 'found' || state === 'none'"
    ref="list"
    role="group"
    :aria-label="t('firstRun.games.folders')"
  >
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
          data-folder-remove
          @click="remove(f.path)"
        />
      </template>
    </ListItem>
  </List>

  <div v-if="state === 'found'">
    <Button ref="addButton" :size="addSize" :icon="FolderPlus" :busy="adding" @click="emit('add')">
      {{ t('firstRun.games.add') }}
    </Button>
  </div>
  <p role="status" class="sr-only">{{ ended }}</p>
</template>
