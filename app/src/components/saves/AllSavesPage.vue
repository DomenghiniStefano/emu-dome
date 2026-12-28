<script lang="ts">
/** The game whose details a row opened: the page, mounted again on the way back, focuses its row. */
let opened: GameId | null = null

/** The remembered game, forgotten once read: the next mount starts from the first row. */
function takeOpened(): GameId | null {
  const id = opened
  opened = null
  return id
}
</script>

<script setup lang="ts">
// V01 «Tutti i salvataggi» (a08-000 … a08-006), a page of Impostazioni › Salvataggi: the search
// and one GameRow `--saves` per game that has saves (what it has saved and its weight; «Messo da
// parte» when its in-game save was set aside, E04). A row opens the game's details on
// «Salvataggi», where the slots, the backups and V03 are. A search that finds nothing says so in a
// live region that is always there (announced when it fills). Nothing saved at all: E03
// (SavesEmpty). The phone on its side keeps the search as the bar's icon until it is pressed.
//
// Saves are named by each library game's `GameId`: games opened from a file outside the library
// have saves too, but are not listed here (the list is the library's).
// Controller / keyboard: the first game takes the focus, or the one whose details are left; B goes
// back (SettingsSubpage).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Search } from '@lucide/vue'
import type { GameId, LibraryGame } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useSettingsChanged } from '@/composables/useSettingsChanged'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { library } from '@/lib/library'
import { EmptyState, EmptyStateShape, IlloScene } from '@/design-system/components/empty-state'
import { GameRow, GameRowKind } from '@/design-system/components/game-row'
import { Input, InputType } from '@/design-system/components/input'
import { List } from '@/design-system/components/list'
import { coverOf } from '@/components/cover/coverOf'
import { usePageAction } from '@/components/shell/usePageAction'
import SavesEmpty from './SavesEmpty.vue'
import SettingsSubpage from './SettingsSubpage.vue'
import { filterByTitle } from './savesModel'
import { useSavesOverview } from './useSavesOverview'
import { useSaveShortcut } from './useSaveShortcut'
import { useSavesSettings } from './useSavesSettings'

const emit = defineEmits<{
  close: []
  /** A game's row: its details, on «Salvataggi». */
  openDetails: [LibraryGame]
  /** E03's «Apri la Libreria». */
  openLibrary: []
  /** E03's «Importa un salvataggio…». */
  openImport: []
}>()

const { t } = useI18n()
const fail = useErrorSink()

const settings = useSavesSettings(fail)
const shortcut = useSaveShortcut(fail)
const { loaded, withSaves, load, rowOf, isBroken } = useSavesOverview(settings.slotCount, fail)

const query = ref('')
const rows = computed(() => filterByTitle(withSaves.value, query.value))

const back = takeOpened()
const firstRow = computed(() => (rows.value.some(g => g.id === back) ? back : rows.value[0]?.id))
function openGame(game: LibraryGame) {
  opened = game.id
  emit('openDetails', game)
}

// ---- The phone on its side: the search is the bar's icon ----

const layout = useDeviceLayout()
const sideways = computed(() => layout.touchDensity.value && !layout.portrait.value)
const searchAsked = ref(false)
const searchShown = computed(() => !sideways.value || searchAsked.value || query.value !== '')
const search = ref<HTMLElement | null>(null)

async function openSearch() {
  searchAsked.value = true
  await nextTick()
  search.value?.querySelector('input')?.focus()
}
usePageAction(() =>
  !searchShown.value && loaded.value && withSaves.value.length > 0
    ? { icon: Search, label: t('saves.search'), run: () => void openSearch() }
    : null,
)

// ---- Loading ----

onMounted(async () => {
  await settings.load()
  await load()
  void shortcut.load()
})
watch(
  () => library.games,
  () => void load(),
)
useSettingsChanged(['saves.slots', 'saves.autoq'], () => void settings.load().then(load))
useSettingsChanged(['pad.combos', 'pad.mod'], () => void shortcut.load())
</script>

<template>
  <SettingsSubpage :title="t('settingsUi.allSaves')" :loaded="loaded" @close="emit('close')">
    <SavesEmpty
      v-if="loaded && withSaves.length === 0"
      :autoq="settings.autoq.value"
      :combo="shortcut.combo.value"
      :save-key="layout.touchDensity.value || uiMode.tv ? null : shortcut.key"
      @open-library="emit('openLibrary')"
      @import="emit('openImport')"
    />
    <template v-else-if="loaded">
      <div v-if="searchShown" ref="search">
        <Input
          v-model="query"
          :type="InputType.Search"
          :aria-label="t('saves.search')"
          :placeholder="t('saves.search')"
        />
      </div>
      <List v-if="rows.length">
        <GameRow
          v-for="game in rows"
          :key="game.id"
          v-bind="coverOf(game)"
          :kind="GameRowKind.Saves"
          :meta="rowOf(game)"
          :set-aside="isBroken(game)"
          :data-nav-initial="game.id === firstRow ? '' : undefined"
          @open="openGame(game)"
        />
      </List>
      <div role="status">
        <EmptyState
          v-if="!rows.length"
          :shape="EmptyStateShape.Compact"
          :illo="IlloScene.Search"
          :title="t('saves.noResults.title', { query })"
          :text="t('saves.noResults.text')"
        />
      </div>
    </template>
  </SettingsSubpage>
</template>
