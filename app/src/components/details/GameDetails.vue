<script setup lang="ts">
// Game details (#34, #120), inside the Library section. L04 on top (DetailsHero); under it the
// tabs (tabs.ts): «Salvataggi» (the game's Cloud row, the in-game save, the quick saves),
// «Impostazioni · n» only while the game has settings of its own (useGameOverrides: when the last
// one is reset the tab goes and the details show «Salvataggi»), «Informazioni» (the file, play
// time, the regional versions, the game file on Google Drive, the cover). «…» offers L12
// «Scegli la copertina…», «Rinomina…» (GameRenameDialog), «Impostazioni solo per questo gioco»
// (Settings at «Solo questo gioco»), «Rimappa i pulsanti per questo gioco» (C02 at that level),
// and the favourite / hidden / grouping actions. «Versioni» › «Mostra questa in libreria» switches
// the details to that version (`version`).
//
// The tab row stays at the top while the page scrolls (sticky), underlined on every device. A
// change of tab never moves the page (#191): the panel is at least as tall as the page's window,
// so the page is never shortened under its scroll while the new tab is empty or loading, and the
// scroll is put back where the tab row was (`keptScroll`).
//
// Controller / keyboard: the shell's nav scope covers it; this view's own steps (nav.ts
// `useNavSection`): L1 / R1 change tab, back (B, Esc) returns to the library on this game's
// cover (the shell's route does it).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type GameId, type LibraryGame } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { useSeparateGame } from '@/composables/useSeparateGame'
import { library } from '@/lib/library'
import { useGameUnavailable } from '@/composables/useGameUnavailable'
import { Tabs, TabsList, TabsSize, TabsTrigger } from '@/design-system-legacy/components/tabs'
import CoverPicker from '@/components/cover/CoverPicker.vue'
import GameRenameDialog from '@/components/cover/GameRenameDialog.vue'
import DetailsInfo from './DetailsInfo.vue'
import CheatsPanel from './CheatsPanel.vue'
import DetailsSaves from './DetailsSaves.vue'
import DetailsSettings from './DetailsSettings.vue'
import DetailsHero from './DetailsHero.vue'
import { cycle } from '@/lib/cycle'
import { isDetailsTab, keptScroll, shownTabs, tabShown, type DetailsTab } from './tabs'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { focusInitial, useEscapeBack, useNavSection } from '@/nav'
import { useGameOverrides } from './useGameOverrides'
import { useResumePoint } from './useResumePoint'
import { SectionPage, SectionWidth } from '@/design-system-legacy/components/section-page'

const props = defineProps<{ id: GameId }>()
const emit = defineEmits<{
  back: []
  /** `slot`: the quick save to load once the game runs. */
  play: [game: LibraryGame, slot?: number]
  /** «Mostra i backup»: the Saves section on this game. */
  backups: [LibraryGame]
  /** «Importa…»: the Saves section's import, for this game. */
  import: [LibraryGame]
  /** The Settings section at «Solo questo gioco». */
  settings: [LibraryGame]
  /** Button remapping (C02) at «Solo questo gioco». */
  remap: [LibraryGame]
  /** The Cloud section (signing in, the games on Drive). */
  cloud: []
  /** «Versioni» › «Mostra questa in libreria» (#192): the details of that version. */
  version: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const separate = useSeparateGame()
/** A game that cannot start says why and offers the way back (AppShell's dialog). */
const unavailable = useGameUnavailable()

const game = computed(() => library.games.find(g => g.id === props.id) ?? null)
// The game left the library (its folder removed): back to the grid.
watch(game, g => {
  if (!g && library.loaded) emit('back')
})

const { device, phone } = useDeviceLayout()
const { resume, reload: reloadResume } = useResumePoint(game)
const overrides = useGameOverrides(game)

// ---- L04: «Riprendi» / «Gioca», the favourite, «…» ----
function play() {
  const g = game.value
  if (!g) return
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('play', g, resume.value?.slot ?? undefined)
}

/** «Versioni» › «Gioca questa» (#102): that version, or why it cannot start. */
function playVersion(g: LibraryGame) {
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('play', g)
}

async function setFlags(flags: { favourite?: boolean; hidden?: boolean }) {
  const g = game.value
  if (!g) return
  try {
    await emu.library.setFlags(g.id, flags)
  } catch (e) {
    failWith(e)
  }
}

/** «Separa dal gruppo» / «Ripristina il raggruppamento automatico» (#192). */
async function setSeparated(separated: boolean) {
  const g = game.value
  if (!g) return
  await separate(g, separated)
}

// L12, from «…» or from «Informazioni», and «Rinomina…»; closing them puts the focus on «…».
const hero = ref<InstanceType<typeof DetailsHero> | null>(null)
const pickingCover = ref(false)
const renaming = ref(false)
function closeCoverPicker() {
  pickingCover.value = false
  void nextTick(() => hero.value?.focusMore())
}
function closeRename() {
  renaming.value = false
  void nextTick(() => hero.value?.focusMore())
}

// ---- Tabs ----
const root = ref<HTMLElement | null>(null)
/** Where the tab row sits in the page when not stuck (an empty marker just above it). */
const tabsAt = ref<HTMLElement | null>(null)
const shown = computed(() => shownTabs(overrides.rows.value.length))
const current = ref<DetailsTab>('saves')

/** Shows `tab` with the page kept where it is (#191). */
function show(tab: DetailsTab) {
  if (tab === current.value) return
  const page = root.value
  const keep = page && tabsAt.value ? keptScroll(page.scrollTop, tabsAt.value.offsetTop) : null
  current.value = tab
  void nextTick(() => {
    if (page && keep !== null) page.scrollTop = keep
  })
}
function selectTab(value: unknown) {
  if (isDetailsTab(value)) show(value)
}
/** The shown tab's trigger takes the focus when `when` holds for the focus now. The row is always
 * in view (sticky): the focus moves without scrolling the page. */
function focusTab(when: (list: HTMLElement) => boolean) {
  void nextTick(() => {
    const list = root.value?.querySelector<HTMLElement>('[role="tablist"]')
    if (!list || !when(list)) return
    list.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
  })
}

// The last setting of the game reset: «Impostazioni» goes, the details show «Salvataggi»; a focus
// left in the tab that went (or nowhere) lands on «Salvataggi».
watch(shown, tabs => {
  const next = tabShown(current.value, tabs)
  if (next === current.value) return
  show(next)
  focusTab(() => !root.value?.contains(document.activeElement))
})

/** L1 / R1: the previous / next tab; the focus follows when it was on the tabs. */
function step(dir: -1 | 1) {
  show(cycle(shown.value, current.value, dir))
  focusTab(list => list.contains(document.activeElement))
}
const tabLabel = (tab: DetailsTab) =>
  tab === 'settings'
    ? t('details.tabs.settingsCount', { n: overrides.rows.value.length })
    : t(`details.tabs.${tab}`)

// ---- Mount: the focus on «Riprendi» (or the way back); B, Esc and L1 / R1 are this view's ----
useNavSection(root, { tab: step, back: () => emit('back') })
useEscapeBack(root, () => emit('back'))
onMounted(async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
  await reloadResume()
})
</script>

<template>
  <div
    v-if="game"
    ref="root"
    class="relative flex min-h-legacy-0 flex-1 flex-col overflow-y-auto touch:text-legacy-lead"
  >
    <DetailsHero
      ref="hero"
      :game="game"
      :phone="phone"
      :resume="resume"
      @back="emit('back')"
      @play="play"
      @cover="pickingCover = true"
      @flags="setFlags"
      @rename="renaming = true"
      @separated="setSeparated"
      @settings="emit('settings', game!)"
      @remap="emit('remap', game!)"
    />

    <div ref="tabsAt" aria-hidden="true" />
    <!-- Stuck at the top of the page while it scrolls, on the page's own ground. -->
    <Tabs
      class="sticky top-legacy-0 z-legacy-sticky shrink-0 bg-legacy-bg"
      :model-value="current"
      :size="TabsSize.Large"
      @update:model-value="selectTab"
    >
      <TabsList
        class="px-legacy-section-x touch:px-legacy-section-touch"
        :aria-label="t('details.tabsLabel')"
      >
        <TabsTrigger v-for="tab in shown" :key="tab" :value="tab">
          {{ tabLabel(tab) }}
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <SectionPage
      :width="SectionWidth.Full"
      :scroll="false"
      class="min-h-full shrink-0"
      role="tabpanel"
      :aria-label="tabLabel(current)"
    >
      <DetailsSaves
        v-if="current === 'saves'"
        :game="game"
        :phone="phone"
        @play="slot => emit('play', game!, slot)"
        @backups="emit('backups', game!)"
        @import="emit('import', game!)"
        @changed="reloadResume"
        @cloud="emit('cloud')"
      />
      <DetailsSettings
        v-else-if="current === 'settings'"
        :game="game"
        :rows="overrides.rows.value"
        :phone="phone"
        @reset="overrides.reset"
        @reset-all="overrides.resetAll"
        @open="emit('settings', game!)"
      />
      <CheatsPanel v-else-if="current === 'cheats'" :game-id="game.id" />
      <DetailsInfo
        v-else
        :game="game"
        :device="device"
        @cover="pickingCover = true"
        @play="playVersion"
        @version="g => emit('version', g)"
        @cloud="emit('cloud')"
      />
    </SectionPage>

    <CoverPicker v-if="pickingCover" :game="game" @close="closeCoverPicker" />
    <GameRenameDialog v-if="renaming" :game="game" @close="closeRename" />
  </div>
</template>
