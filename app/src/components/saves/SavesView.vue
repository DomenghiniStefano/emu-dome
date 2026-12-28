<script setup lang="ts">
// The Saves section (r08: V01 list, V02 one game, V03 a slot, V05 import, E03 empty): on the
// left «Salvataggi» with «Importa un salvataggio…», the search and the games that have saves; on
// the right the chosen game (V02) or the import (V05). No saves at all: E03. The in-game save set
// aside as unreadable (E04) shows as a Banner over the backups. Two versions of a save from Google
// Drive (V06 / G04) are the Cloud's: cloud/CloudConflictDialog.vue, outside this section.
//
// Saves are named by each library game's `GameId`: games opened from a file outside the library
// have saves too, but are not listed here (the list is the library's).
//
// The parts and their logic live in saves/: this view loads, decides what is shown and passes
// the events on. Controller / keyboard: the shell's nav scope covers this view; the dialogs and
// menus open their own.
//
// The phone, upright or on its side: one column, the list of games first, «Importa un
// salvataggio…» in the shell's bar; picking one (or the import) opens its panel in place of the
// list, with «‹ Salvataggi» back to it (B / Android's back too). Opened for a game (`arrival`),
// the panel shows first. On its side the panel's head stands in a column beside its blocks.
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Download } from '@lucide/vue'
import { emu, type GameId, type GameSaves, type LibraryGame } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useSettingsChanged } from '@/composables/useSettingsChanged'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { library } from '@/lib/library'
import { focusInitial, useNavSection } from '@/nav'
import { useFocusWhenLoaded } from '@/composables/useFocusWhenLoaded'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import { sectionPageVariants } from '@/design-system/components/section-page/variants'
import { loadGameSaves } from '@/components/details/gameSaves'
import { usePageAction } from '@/components/shell/usePageAction'
import PickGameDialog from './PickGameDialog.vue'
import SavesEmpty from './SavesEmpty.vue'
import SavesGameList from './SavesGameList.vue'
import SavesGamePanel from './SavesGamePanel.vue'
import SavesImport from './SavesImport.vue'
import type { PanelForm } from './SavesPanel.vue'
import { focusGameRow } from './savesFocus'
import { filterByTitle, panelShown as panelShownFor, sortByTitle } from './savesModel'
import { useSaveImport } from './useSaveImport'
import { useSavesOverview } from './useSavesOverview'
import { useSaveShortcut } from './useSaveShortcut'
import { useSavesSettings } from './useSavesSettings'
import { innerSlide } from '@/components/shell/pageMotion'

const props = defineProps<{
  /**
   * Opened for one game (the shell's route, read on mount): «Salvataggi» on a «Continua a
   * giocare» card (L01), «Mostra i backup» (L05) show it; `importing`, «Importa…» (L05), opens
   * its import (V05); Settings' `saves.import` (#112) the import with no game (`game` null).
   */
  arrival: { game: GameId | null; importing: boolean } | null
}>()
const emit = defineEmits<{
  openGame: [game: LibraryGame, slot: number]
  /** «Dettagli del gioco» (L04). */
  openDetails: [LibraryGame]
  openLibrary: []
}>()

const { t } = useI18n()
const toasts = useToasts()
const fail = useErrorSink()

const settings = useSavesSettings(fail, props.arrival?.game ?? null)
const shortcut = useSaveShortcut(fail)
const overview = useSavesOverview(settings.slotCount, fail)
const { loaded, withSaves } = overview
const titleId = useId()

// ---- V01: the list and its search ----

const query = ref('')
const rows = computed(() =>
  filterByTitle(withSaves.value, query.value).map(game => ({
    game,
    line: overview.rowOf(game),
    broken: overview.isBroken(game),
  })),
)

// ---- V02: one game ----

const mode = ref<'game' | 'import'>('game')
// Read once: the shell drops the arrival after this section has mounted.
const arrival = props.arrival
const selectedId = ref<GameId | null>(arrival?.game ?? null)
const selected = computed(
  () => withSaves.value.find(g => g.id === selectedId.value) ?? withSaves.value[0] ?? null,
)
const details = ref<GameSaves | null>(null)

async function loadDetails() {
  const g = selected.value
  if (!g) {
    details.value = null
    return
  }
  try {
    const saves = await loadGameSaves(g, settings.slotCount.value)
    // Rule 7: another game chosen meanwhile, its own load shows.
    if (selected.value?.id === g.id) details.value = saves
  } catch (e) {
    if (selected.value?.id === g.id) fail(e)
  }
}
watch(selected, () => void loadDetails())

async function refresh() {
  await overview.load()
  await loadDetails()
}

// ---- The phone: one column ----

const layout = useDeviceLayout()
const oneColumn = layout.touchDensity
/** Where a slot is deleted from, for X04's sentence. */
const device = computed(() => (oneColumn.value ? 'phone' : uiMode.tv ? 'tv' : 'desk'))
const form = computed<PanelForm>(() =>
  !oneColumn.value ? 'side' : layout.portrait.value ? 'page' : 'split',
)
/** One column: the list shows, not the panel. Opened for a game, its panel first. */
const listOpen = ref(arrival === null)
const listShown = computed(() => !oneColumn.value || listOpen.value)
const panelShown = computed(() =>
  panelShownFor(oneColumn.value, listOpen.value, mode.value === 'import', rows.value.length),
)

/** One column: the panel in place of the list, its first control focused. */
function openPanel() {
  listOpen.value = false
  void nextTick(() => {
    if (oneColumn.value && root.value) focusInitial(root.value)
  })
}
/** One column: back to the list, on the game that was shown (the phone marks no row current). */
function showList() {
  listOpen.value = true
  void nextTick(() => {
    if (root.value) focusGameRow(root.value, selected.value?.id ?? null)
  })
}

function pick(g: LibraryGame) {
  selectedId.value = g.id
  mode.value = 'game'
  openPanel()
}

/** «Annulla» of the import: the game shown before, or the list in one column. */
function cancelImport() {
  mode.value = 'game'
  if (oneColumn.value) showList()
}

/** «Gioca da qui»: the chosen game, on that slot. */
function playSlot(slot: number) {
  const g = selected.value
  if (g) emit('openGame', g, slot)
}

/** The in-game save's export is running (its button turns). */
const exporting = ref(false)
/** The backup being restored (its button turns), its name. */
const restoring = ref<string | null>(null)

async function exportInGame() {
  const g = selected.value
  if (!g || exporting.value) return
  exporting.value = true
  try {
    if (await emu.saves.export(g.id, { kind: 'inGame' })) toasts.notify(t('saves.exported'))
  } catch (e) {
    fail(e)
  } finally {
    exporting.value = false
  }
}

async function restore(name: string) {
  const g = selected.value
  if (!g || restoring.value !== null) return
  restoring.value = name
  try {
    await emu.saves.restore(g.id, name)
    toasts.notify(t('saves.restored'))
  } catch (e) {
    fail(e)
  } finally {
    restoring.value = null
  }
  await refresh()
}

// ---- V05: import ----

const importer = useSaveImport(settings.slotCount, fail, async g => {
  toasts.notify(t('saves.imported'))
  mode.value = 'game'
  selectedId.value = g.id
  await refresh()
})
const { candidate, target, targetFound, targetSaves, choosingGame, importing, picking } = importer
const gamesByTitle = computed(() => sortByTitle(library.games))

function startImport() {
  mode.value = 'import'
  importer.reset()
  openPanel()
}

/** «Importa…» on a game's in-game save: the import, for that game. */
async function importInto(g: LibraryGame) {
  mode.value = 'import'
  await importer.resetFor(g.id)
  openPanel()
}

// The phone's «Importa un salvataggio…», in the shell's bar while the list shows.
usePageAction(() =>
  oneColumn.value && listOpen.value && loaded.value && withSaves.value.length > 0
    ? { icon: Download, label: t('saves.importOne'), run: startImport }
    : null,
)

// ---- Loading ----

const root = ref<HTMLElement | null>(null)
useFocusWhenLoaded(root, loaded)
// One column on a panel: B / Android's back return to the list; anywhere else the shell's back.
useNavSection(root, { back: () => (oneColumn.value && !listOpen.value ? showList() : false) })
watch(
  () => library.games,
  () => void refresh(),
)

onMounted(async () => {
  await settings.load()
  if (arrival?.importing) {
    mode.value = 'import'
    if (arrival.game) await importer.resetFor(arrival.game)
    else importer.reset()
  }
  await refresh()
  void shortcut.load()
})
useSettingsChanged(['saves.slots', 'saves.autoq'], () => void settings.load().then(() => refresh()))
useSettingsChanged(['pad.combos', 'pad.mod'], () => void shortcut.load())
</script>

<template>
  <div ref="root" class="flex min-h-0 min-w-0 flex-1">
    <!-- E03: nothing saved yet. -->
    <SectionPage
      v-if="loaded && withSaves.length === 0 && mode === 'game'"
      :title="t('shell.saves')"
      :width="SectionPageWidth.Wide"
      tab-title
    >
      <SavesEmpty
        :autoq="settings.autoq.value"
        :combo="shortcut.combo.value"
        :save-key="device === 'desk' ? shortcut.key : null"
        @open-library="emit('openLibrary')"
        @import="startImport"
      />
    </SectionPage>

    <main
      v-else-if="loaded"
      data-slot="ed-page"
      :data-width="SectionPageWidth.Wide"
      :aria-labelledby="listShown ? titleId : undefined"
      :aria-label="listShown ? undefined : t('shell.saves')"
      :class="sectionPageVariants({ width: SectionPageWidth.Wide })"
    >
      <div
        :class="
          oneColumn
            ? 'relative flex min-w-0 flex-col gap-(--d-block-gap) overflow-x-clip'
            : 'grid grid-cols-(--d-saves-cols) items-start gap-(--d-saves-gap)'
        "
      >
        <!-- The phone: a game's panel (or the import) comes in over the list and goes back the
             same way (shell/pageMotion.ts `innerSlide`); nothing moves on the desktop. -->
        <Transition v-bind="innerSlide(oneColumn, !listOpen)">
          <SavesGameList
            v-if="listShown"
            v-model:query="query"
            :title-id="titleId"
            :rows="rows"
            :current="mode === 'game' && !oneColumn ? (selected?.id ?? null) : null"
            :import-here="!oneColumn"
            @pick="pick"
            @import="startImport"
          />
        </Transition>

        <Transition v-bind="innerSlide(oneColumn, !listOpen)">
          <SavesImport
            v-if="panelShown && mode === 'import'"
            :candidate="candidate"
            :target="target"
            :target-found="targetFound"
            :target-saves="targetSaves"
            :importing="importing"
            :picking="picking"
            :form="form"
            @back="showList"
            @pick-file="importer.pickFile"
            @choose-game="choosingGame = true"
            @cancel="cancelImport"
            @import="importer.run"
          />

          <SavesGamePanel
            v-else-if="panelShown && selected && details"
            :game="selected"
            :saves="details"
            :detail="overview.detailOf(selected)"
            :form="form"
            :device="device"
            :exporting="exporting"
            :restoring="restoring"
            @back="showList"
            @open-details="emit('openDetails', selected)"
            @export-in-game="exportInGame"
            @import-here="importInto(selected)"
            @play="playSlot"
            @restore="restore"
            @changed="refresh"
          />
        </Transition>
      </div>
    </main>

    <!-- V05: «Scegli il gioco» -->
    <PickGameDialog
      v-model:open="choosingGame"
      :games="gamesByTitle"
      :chosen="target"
      @choose="importer.chooseTarget"
    />
  </div>
</template>
