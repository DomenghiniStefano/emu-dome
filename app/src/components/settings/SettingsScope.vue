<script setup lang="ts">
// The level a settings page changes: the package's ScopeBar («Valgono per · Tutti i giochi ·
// <Console ⌄> · Un gioco ⌄», DS.md «ScopeBar», SCHERMATE «T01»). The console's voice opens the
// consoles, «Un gioco» its picker (ScopeGamePicker: the page's games with a search, a11-205…208);
// under the voices what changes at this level (on the desk and in TV only at «Tutti i giochi»), and
// «Mostra solo le modificate» (in TV too, a11-102, 201), then «Ripristina tutte» while the level
// has a value of its own (ResetAllButton: every page's values of that level, asked first). A page with
// one level shows its `pageNote` in the bar's place, or the bar's line «Valgono per tutta l'app.».
// The levels, the game and the picker's games are useSettingsScope's; the bar's `step` is the
// controller's level keys, L2 / R2 (the host's `level`).
import { computed, nextTick, ref } from 'vue'
import type { LibraryGame } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { ScopeBar, ScopeKind } from '@/design-system/components/scope-bar'
import ResetAllButton from './ResetAllButton.vue'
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
  /** The level edited has a value of its own somewhere: «Ripristina tutte» is offered. */
  resettable?: boolean
}>()
const emit = defineEmits<{ resetAll: [] }>()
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

/** What «Ripristina tutte» puts back, at the level in effect. */
const resetText = computed(() => {
  const l = props.scopeBar.effective.value
  if (l === 'console') return t('settingsUi.resetAll.console', { console: consoleName.value })
  if (l === 'game')
    return t('settingsUi.resetAll.game', {
      title: props.scopeBar.game.value?.title ?? '',
      console: consoleName.value,
    })
  return t('settingsUi.resetAll.global')
})
/** Confirmed: the focus goes to the level chosen (or the bar's first control) before the button
 * goes with the values it resets. */
function resetAll() {
  const root = (bar.value as { $el?: Element } | null)?.$el
  const target =
    root instanceof Element ? root.querySelector<HTMLElement>('input:checked, input, button') : null
  target?.focus()
  void nextTick(() => emit('resetAll'))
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
    :filter="filter"
  >
    <template v-if="resettable" #actions>
      <ResetAllButton :text="resetText" @confirm="resetAll" />
    </template>
    <template #game="{ close }">
      <ScopeGamePicker :games="scopeBar.pickable.value" @pick="pick($event, close)" />
    </template>
  </ScopeBar>
</template>
