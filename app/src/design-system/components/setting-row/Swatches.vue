<script setup lang="ts">
// The accent circles (Kit SettingRow «Colore d'accento», `ed-swatches`): one per accent, in the
// order the caller gives (Ambra, Viola, Blu, Verde acqua, Rosa), each with its own `data-accent` so
// it shows its colour whatever accent is in use; the chosen one with the tick on its colour, the
// chosen accent's name after them (`aria-hidden`: each circle is named). A `radiogroup` named by
// the row (`labelledby`, `describedby`) on Reka's RadioGroup: one Tab stop, the arrows move to the
// next circle and choose it (the choice follows the focus); on the desktop the Tooltip names the
// circle under the pointer or the focus. In TV the row's ◀ ▶ choose (SettingRow).
// `disabled`: `aria-disabled` on each circle; the row it sits in stops the press and the arrows.
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { Tooltip, useTooltip } from '@/design-system/components/tooltip'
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
const tip = useTooltip()
const tipText = computed(() => tip.anchor.value?.getAttribute('aria-label') ?? '')
</script>

<template>
  <div data-slot="ed-swatches" :class="SWATCHES">
    <RadioGroupRoot v-model="model" as-child orientation="horizontal" :loop="false">
      <div
        data-slot="ed-swatches__set"
        role="radiogroup"
        :aria-labelledby="labelledby"
        :aria-describedby="describedby"
        :class="SWATCH_SET"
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
