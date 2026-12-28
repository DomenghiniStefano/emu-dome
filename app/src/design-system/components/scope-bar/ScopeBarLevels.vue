<script setup lang="ts">
// Ridisegno 2 · 03: SUPERSEDED by ScopeBar.vue (the package's «Valgono per · Tutti i giochi ·
// <Console ⌄> · Un gioco ⌄»); kept, unchanged, for SettingsScope.vue and ControlsRemap.vue until
// their screens move to it, then deleted with its constants (variants.ts «ScopeBarLevels»).
// The level the Settings change (Kit «ScopeBar»): «Stai cambiando le impostazioni di» Tutti i
// giochi, a console, or a game. It decides what the rows under it change (SettingRow). Drawn only:
// the screen gives the levels (settingsPage.ts) and the note.
//
// - `levels`: two from the Settings (Tutti i giochi, a console), three from a game. Each has its
//   `name`, a `short` one for the phone («Tutti», «Gioco»), its `hint` line; the console's level
//   has `consoles`: its name is then a Select in the line («Console: Nintendo DS», `v-model:console`,
//   their `short` names on the phone), and choosing a console chooses that level too.
// - `note`: what changes at this level, under the levels (`role="status"`: a new level is said);
//   with no levels, the line in their place (default: «Valgono per tutta l'app.»).
// - `filter`: «Solo le modificate» (`v-model:changedOnly`), right of the label (at the bottom on
//   the phone).
// - No levels: the row that takes the bar's place, «Valgono per tutta l'app.», with the filter if
//   `filter`.
// The levels are a radio group: the d-pad and the arrows move between them, A or a press chooses.
// `step(dir)` chooses the level before or after, without going round (L2 / R2 in TV, wired by the
// screen: false at an end).
import { computed, useId } from 'vue'
import { Check, Info } from '@lucide/vue'
import { Select, SelectForm, type SelectOption } from '@/design-system/components/select'
import { Switch } from '@/design-system/components/switch'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  SCOPE,
  SCOPE_FILTER,
  SCOPE_HINT,
  SCOPE_HIT,
  SCOPE_LABEL,
  SCOPE_LONG,
  SCOPE_NAME,
  SCOPE_NAME_TEXT,
  SCOPE_NONE_ICON,
  SCOPE_NONE_NOTE,
  SCOPE_NOTE,
  SCOPE_OPT,
  SCOPE_OPTS,
  SCOPE_RADIO,
  SCOPE_SELECT,
  SCOPE_SHORT,
  SCOPE_TICK,
  SCOPE_TOP,
} from './variants'
import type { ScopeLevel } from './scopeBar'
import { neighbour } from '@/design-system/components/setting-row/settingRow'

const props = defineProps<{
  levels: readonly ScopeLevel[]
  note?: string
  filter?: boolean
}>()
const level = defineModel<string>({ default: '' })
const consoleValue = defineModel<string>('console', { default: '' })
const changedOnly = defineModel<boolean>('changedOnly', { default: false })
const texts = useDsTexts()

const id = useId()
const ids = { label: `${id}-label`, filter: `${id}-filter` }
const none = computed(() => props.levels.length === 0)
const consoleName = (options: readonly SelectOption[]) =>
  texts.value.scopeConsole.replace(
    '{name}',
    options.find(o => o.value === consoleValue.value)?.label ?? '',
  )
function pickConsole(value: string, levelValue: string) {
  consoleValue.value = value
  level.value = levelValue
}

function step(dir: -1 | 1): boolean {
  const values = props.levels.map(l => l.value)
  const next = neighbour(values, values.indexOf(level.value), dir)
  if (next === null) return false
  level.value = next
  return true
}
defineExpose({ step })
</script>

<template>
  <!-- `data-nav-sticky`: in TV the rows scroll under it, and ↑ still reaches them (nav.ts). -->
  <div data-slot="ed-scope" data-nav-sticky :class="SCOPE">
    <!-- With no levels the note alone, or beside the filter: one line either way. -->
    <div data-slot="ed-scope__top" data-nav-row :class="SCOPE_TOP">
      <p v-if="none" data-slot="ed-scope__note" :class="SCOPE_NONE_NOTE">
        <Info :class="SCOPE_NONE_ICON" aria-hidden="true" /><span>{{
          note ?? texts.scopeAppWide
        }}</span>
      </p>
      <p v-else :id="ids.label" data-slot="ed-scope__label" :class="SCOPE_LABEL">
        {{ texts.scopeLabel }}
      </p>
      <label v-if="filter" data-slot="ed-scope__filter" :class="SCOPE_FILTER">
        <span :id="ids.filter">{{ texts.scopeChangedOnly }}</span>
        <Switch v-model="changedOnly" :labelledby="ids.filter" />
      </label>
    </div>
    <template v-if="!none">
      <div
        data-slot="ed-scope__opts"
        data-nav-row
        role="radiogroup"
        :aria-labelledby="ids.label"
        :class="SCOPE_OPTS"
      >
        <div v-for="l in levels" :key="l.value" data-slot="ed-scope__opt" :class="SCOPE_OPT">
          <label data-slot="ed-scope__hit" :class="SCOPE_HIT">
            <input
              type="radio"
              data-ring="inner"
              :name="ids.label"
              :checked="l.value === level"
              :aria-labelledby="
                l.hint ? `${id}-${l.value}-name ${id}-${l.value}-hint` : `${id}-${l.value}-name`
              "
              :class="SCOPE_RADIO"
              @change="level = l.value"
            />
          </label>
          <span :id="`${id}-${l.value}-name`" data-slot="ed-scope__name" :class="SCOPE_NAME">
            <Check v-if="l.value === level" :class="SCOPE_TICK" aria-hidden="true" />
            <Select
              v-if="l.consoles"
              :model-value="consoleValue"
              :options="l.consoles"
              :form="SelectForm.Inline"
              :aria-label="consoleName(l.consoles)"
              :class="SCOPE_SELECT"
              @update:model-value="(v: string) => pickConsole(v, l.value)"
            />
            <template v-else-if="l.short">
              <span :class="SCOPE_LONG">{{ l.name }}</span>
              <span :class="SCOPE_SHORT">{{ l.short }}</span>
            </template>
            <span v-else :class="SCOPE_NAME_TEXT">{{ l.name }}</span>
          </span>
          <span
            v-if="l.hint"
            :id="`${id}-${l.value}-hint`"
            data-slot="ed-scope__hint"
            :class="SCOPE_HINT"
            >{{ l.hint }}</span
          >
        </div>
      </div>
      <p v-if="note" data-slot="ed-scope__note" role="status" :class="SCOPE_NOTE">{{ note }}</p>
    </template>
  </div>
</template>
