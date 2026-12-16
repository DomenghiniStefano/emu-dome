<script setup lang="ts">
// The accent circles (Kit SettingRow «Colore d'accento», `ed-swatches`): one per accent, in the
// order the caller gives (Ambra, Viola, Blu, Verde acqua, Rosa), each with its own `data-accent` so
// it shows its colour whatever accent is in use; the chosen one with the tick on its colour, the
// chosen accent's name after them (`aria-hidden`: each circle is named). A `radiogroup` named by
// the row (`labelledby`, `describedby`) on Reka's RadioGroup: one Tab stop; the arrows (and the
// d-pad, which nav.ts hands to it) move to the next circle and choose it, the choice following the
// focus (taken here: Reka's own only moves the focus), not round (past an end nav.ts moves on); on the desktop the Tooltip names the
// circle under the pointer or the focus. In TV the row's ◀ ▶ choose (SettingRow).
// `disabled`: `aria-disabled` on each circle, still reached; a press and the arrows choose nothing.
import { computed, nextTick, ref } from 'vue'
import { Check } from '@lucide/vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { Tooltip, useTooltip } from '@/design-system/components/tooltip'
import { neighbour } from './settingRow'
import { SWATCH, SWATCH_NAME, SWATCH_SET, SWATCH_TICK, SWATCHES } from './variants'

const props = defineProps<{
  /** `value`: the accent's id (`dome`, `iris`, `cobalt`, `lagoon`, `berry`); `label` its name. */
  options: readonly { value: string; label: string }[]
  labelledby?: string
  describedby?: string
  disabled?: boolean
}>()
const model = defineModel<string>({ required: true })

const name = computed(() => props.options.find(o => o.value === model.value)?.label ?? '')
const set = ref<HTMLElement | null>(null)
// Unavailable: a press stops here, before Reka's item chooses.
function inert(e: MouseEvent) {
  if (!props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
async function arrows(e: KeyboardEvent) {
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  if (dir === 0 || props.disabled) return
  const values = props.options.map(o => o.value)
  const next = neighbour(values, values.indexOf(model.value), dir)
  // At an end the key goes on to nav.ts, which moves on.
  if (next === null) return
  e.preventDefault()
  e.stopPropagation()
  model.value = next
  await nextTick()
  set.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
}

const tip = useTooltip()
const tipText = computed(() => tip.anchor.value?.getAttribute('aria-label') ?? '')
</script>

<template>
  <div data-slot="ed-swatches" :class="SWATCHES">
    <RadioGroupRoot v-model="model" as-child orientation="horizontal" :loop="false">
      <div
        ref="set"
        data-slot="ed-swatches__set"
        role="radiogroup"
        :aria-labelledby="labelledby"
        :aria-describedby="describedby"
        :class="SWATCH_SET"
        @keydown.capture="arrows"
        @click.capture="inert"
      >
        <RadioGroupItem v-for="o in options" :key="o.value" as-child :value="o.value">
          <button
            type="button"
            data-slot="ed-swatch"
            data-ring
            :data-accent="o.value"
            :aria-label="o.label"
            :aria-disabled="disabled ? 'true' : undefined"
            :class="SWATCH"
            v-on="tip.on"
          >
            <Check :class="SWATCH_TICK" aria-hidden="true" />
          </button>
        </RadioGroupItem>
      </div>
    </RadioGroupRoot>
    <span data-slot="ed-swatches__name" :class="SWATCH_NAME" aria-hidden="true">{{ name }}</span>
    <Tooltip
      v-if="tip.open.value && tip.anchor.value"
      :anchor="tip.anchor.value"
      :text="tipText"
      @close="tip.hide"
    />
  </div>
</template>
