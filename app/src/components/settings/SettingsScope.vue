<script setup lang="ts">
// The level a settings page changes (Kit «ScopeBar»; Screens r11 «Livelli delle impostazioni»):
// «Tutti i giochi», a console with its Select, and «Questo gioco» when the page was opened for one;
// under them what changes at this level (on the desk and in TV only at «Tutti i giochi»), and
// «Solo le modificate» (on the desk and the phone on every page, app-wide ones included, r11
// «Controlli di riga» -d / -p, but «Online e integrazioni»; never in TV, whose frames draw none).
// A page with one level shows its `pageNote`, or the bar's line «Valgono per tutta l'app.». The levels and their
// names are useSettingsScope's; the bar's `step` is the controller's level keys, L2 / R2 (the
// host's `level`).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { uiMode } from '@/composables/useUiMode'
import { ScopeBarLevels as ScopeBar, type ScopeLevel } from '@/design-system/components/scope-bar'
import type { GameFocus } from '@/lib/gameDetails'
import type { EditLevel } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'

const props = defineProps<{
  scopeBar: ReturnType<typeof useSettingsScope>
  gameFocus: GameFocus | null
  /** The phone: the note says what a console or a game level changes too. Desk and TV write it
   * only at «Tutti i giochi» (r11 «Livelli delle impostazioni» -d / -t draw none at a console). */
  levelNotes: boolean
  /** «Solo le modificate» on this page (not on the shortest ones, settingsPage's `NO_FILTER`). */
  filter: boolean
  /** A page with one level: its line in the levels' place (settingsPage's `pageNote`); none: the
   * bar's own app-wide line. */
  pageNote?: string
}>()
const onlyChanged = defineModel<boolean>('onlyChanged', { required: true })
const { t } = useI18n()

const consoleName = computed(() => {
  const c = props.scopeBar.contextConsole.value
  return c ? t(`console.${c}`) : ''
})
const levels = computed<ScopeLevel[]>(() =>
  props.scopeBar.scoped.value
    ? props.scopeBar.levels.value.map((l): ScopeLevel => {
        if (l === 'console')
          return {
            value: l,
            name: props.scopeBar.levelName(l),
            hint: consoleName.value
              ? t('controls.scope.consoleHint', { console: consoleName.value })
              : undefined,
            consoles: props.scopeBar.consoleOptions.value.map(o => ({
              value: o.id,
              label: t(`console.${o.id}`),
              short: t(`consoleShort.${o.id}`),
            })),
          }
        if (l === 'game')
          return {
            value: l,
            name: props.scopeBar.levelName(l),
            short: t('controls.scope.gameShort'),
            hint: props.gameFocus?.title,
          }
        return {
          value: l,
          name: props.scopeBar.levelName(l),
          short: t('controls.scope.globalShort'),
          hint: t('controls.scope.globalHint'),
        }
      })
    : [],
)
/** What changes at the level in effect. */
const note = computed(() => {
  const l = props.scopeBar.effective.value
  if (l !== 'global' && !props.levelNotes) return undefined
  if (l === 'console') return t('settingsUi.scope.consoleLine', { console: consoleName.value })
  if (l === 'game') return t('settingsUi.scope.gameLine', { title: props.gameFocus?.title ?? '' })
  return t('settingsUi.scope.globalLine')
})

// The level chosen is useSettingsScope's own ref: the bar writes it.
const chosenLevel = props.scopeBar.level
const level = computed({
  get: () => props.scopeBar.effective.value,
  set: (v: string) => (chosenLevel.value = v as EditLevel),
})
const consoleValue = computed({
  get: () => props.scopeBar.contextConsole.value ?? '',
  set: (c: string) => props.scopeBar.pickConsole(c),
})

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
    :levels="levels"
    :note="levels.length ? note : pageNote"
    :filter="filter && !uiMode.tv"
  />
</template>
