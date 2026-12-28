<script setup lang="ts">
// The level a settings page changes: the package's ScopeBar («Valgono per · Tutti i giochi ·
// <Console ⌄> · Un gioco ⌄», DS.md «ScopeBar», SCHERMATE «T01»). The console's voice opens the
// consoles, «Un gioco» its picker (ScopeGamePicker: the page's games with a search, a11-205…208);
// under the voices what changes at this level (on the desk and in TV only at «Tutti i giochi»), and
// «Mostra solo le modificate» (desk and phone, never in TV, whose frames draw none). A page with
// one level shows its `pageNote` in the bar's place, or the bar's line «Valgono per tutta l'app.».
// The levels, the game and the picker's games are useSettingsScope's; the bar's `step` is the
// controller's level keys, L2 / R2 (the host's `level`).
import { computed, ref } from 'vue'
import type { LibraryGame } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { uiMode } from '@/composables/useUiMode'
import { ScopeBar, ScopeKind } from '@/design-system/components/scope-bar'
import ScopeGamePicker from './ScopeGamePicker.vue'
import type { EditLevel } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'

const props = defineProps<{
  scopeBar: ReturnType<typeof useSettingsScope>
  /** The phone: the note says what a console or a game level changes too. Desk and TV write it
   * only at «Tutti i giochi». */
  levelNotes: boolean
  /** «Mostra solo le modificate» on this page (not on the shortest ones, settingsPage's `NO_FILTER`). */
  filter: boolean
  /** A page with one level: its line in the levels' place (settingsPage's `pageNote`); none: the
   * bar's own app-wide line. */
  pageNote?: string
}>()
const onlyChanged = defineModel<boolean>('onlyChanged', { required: true })
const { t } = useI18n()

const KIND: Record<EditLevel, ScopeKind> = {
  global: ScopeKind.All,
  console: ScopeKind.Console,
  game: ScopeKind.Game,
}
const LEVEL: Record<ScopeKind, EditLevel> = {
  [ScopeKind.All]: 'global',
  [ScopeKind.Console]: 'console',
  [ScopeKind.Game]: 'game',
}

const kinds = computed(() =>
  props.scopeBar.scoped.value ? props.scopeBar.levels.value.map(l => KIND[l]) : [],
)
const consoles = computed(() =>
  props.scopeBar.consoleOptions.value.map(o => ({
    value: o.id,
    label: t(`console.${o.id}`),
    short: t(`consoleShort.${o.id}`),
  })),
)
const consoleName = computed(() => {
  const c = props.scopeBar.contextConsole.value
  return c ? t(`console.${c}`) : ''
})
/** What changes at the level in effect. */
const note = computed(() => {
  if (kinds.value.length === 0) return props.pageNote
  const l = props.scopeBar.effective.value
  if (l !== 'global' && !props.levelNotes) return undefined
  if (l === 'console') return t('settingsUi.scope.consoleLine', { console: consoleName.value })
  if (l === 'game')
    return t('settingsUi.scope.gameLine', { title: props.scopeBar.game.value?.title ?? '' })
  return t('settingsUi.scope.globalLine')
})

// The level chosen is useSettingsScope's own ref: the bar writes it, and shows the voice chosen
// («Un gioco» too while its picker is open with no game yet).
const chosenLevel = props.scopeBar.level
const level = computed({
  get: () => KIND[props.scopeBar.shown.value],
  set: (k: ScopeKind) => (chosenLevel.value = LEVEL[k]),
})
const consoleValue = computed({
  get: () => props.scopeBar.contextConsole.value ?? '',
  set: (c: string) => props.scopeBar.pickConsole(c),
})
function pick(g: LibraryGame, close: () => void) {
  props.scopeBar.pickGame(g)
  close()
}

const bar = ref<InstanceType<typeof ScopeBar> | null>(null)
/** The controller's level keys: the level before or after, false at an end (the shell's then). */
const step = (dir: -1 | 1): boolean => bar.value?.step(dir) ?? false
defineExpose({ step })
</script>

<template>
  <ScopeBar
    ref="bar"
    v-model="level"
    v-model:console="consoleValue"
    v-model:changed-only="onlyChanged"
    :kinds="kinds"
    :consoles="consoles"
    :game="scopeBar.game.value?.title"
    :note="note"
    :filter="filter && !uiMode.tv"
  >
    <template #game="{ close }">
      <ScopeGamePicker :games="scopeBar.pickable.value" @pick="pick($event, close)" />
    </template>
  </ScopeBar>
</template>
