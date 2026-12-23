<script setup lang="ts">
// One option from a list too long for a Segmented, or whose names are long (Kit «Select»): the
// language, the audio device, the core. On Reka's Select: the field (`role="combobox"`) shows the
// chosen option's name; A or Enter opens the list (nav.ts sends A as Enter to it), which owns every
// arrow while open; A chooses and closes, B closes it without choosing (SelectNavScope), the focus
// back on the field. `form`: a field of its own (`Field`, named by its Field's label through
// `labelledby`) or a choice inside a sentence or a title (`Inline`).
// `sheet` (Ridisegno 25g, Kit Select «Telefono»): the field opens the phone's sheet of radios
// (SelectSheet, named by `title`) instead of the list; the caller says where (the Settings rows on
// the phone). Unavailable, it does not open.
// A long name is cut in the field and whole in its title. Attributes (`id`, `aria-describedby`)
// go to the field.
import type { HTMLAttributes } from 'vue'
import { computed, ref, useTemplateRef } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'
import {
  SelectContent,
  SelectIcon,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectViewport,
} from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import SelectNavScope from './SelectNavScope.vue'
import SelectSheet from './SelectSheet.vue'
import type { SelectOption } from './select'
import {
  SELECT_CHEVRON,
  SELECT_INLINE_CHEVRON,
  SELECT_INLINE_VALUE,
  SELECT_LONG,
  SELECT_SHORT,
  SELECT_LIST,
  SELECT_MARK,
  SELECT_MARK_GLYPH,
  SELECT_OPTION,
  SELECT_OPTION_TEXT,
  SELECT_VALUE,
  SELECT_VIEWPORT,
  SelectForm,
  selectVariants,
} from './variants'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    options: readonly SelectOption[]
    form?: SelectForm
    /** The id of the label that names it (Field's `labelId`). */
    labelledby?: string
    disabled?: boolean
    /** Open the phone's sheet of radios, not the list. */
    sheet?: boolean
    /** The sheet's title (the row's name). */
    title?: string
    class?: HTMLAttributes['class']
  }>(),
  { form: SelectForm.Field },
)
const model = defineModel<string>({ required: true })

const inline = computed(() => props.form === SelectForm.Inline)
const chosenOption = computed(() => props.options.find(o => o.value === model.value))
const chosen = computed(() => chosenOption.value?.label ?? '')

// The field in CSS px, so the list lands under it at any interface scale, and the window as the
// edge it is kept inside (lib/zoomed.ts).
const boundary = zoomedBoundary()
const trigger = useTemplateRef<{ $el: HTMLElement }>('trigger')
const reference = computed(() => (trigger.value ? zoomedReference(trigger.value.$el) : undefined))

const sheetOpen = ref(false)
// Unavailable: a press stops here, before any listener of the caller's (Button's guard).
function openSheet(e: MouseEvent) {
  if (props.disabled) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  sheetOpen.value = true
}
</script>

<template>
  <template v-if="sheet">
    <button
      v-bind="$attrs"
      type="button"
      data-slot="ed-select"
      data-ring
      aria-haspopup="dialog"
      :aria-expanded="sheetOpen"
      :aria-labelledby="labelledby"
      :aria-disabled="disabled ? 'true' : undefined"
      :data-disabled="disabled ? '' : undefined"
      :title="chosen"
      :class="cn(selectVariants({ form }), props.class)"
      @click.capture="openSheet"
    >
      <span :class="SELECT_VALUE">{{ chosen }}</span>
      <ChevronDown :class="SELECT_CHEVRON" aria-hidden="true" />
    </button>
    <SelectSheet v-model="model" v-model:open="sheetOpen" :title="title ?? ''" :options />
  </template>
  <SelectRoot v-else v-model="model" :disabled="disabled">
    <SelectTrigger
      ref="trigger"
      v-bind="$attrs"
      data-slot="ed-select"
      data-ring
      :aria-labelledby="labelledby"
      :title="inline ? undefined : chosen"
      :class="cn(selectVariants({ form }), props.class)"
    >
      <span :class="inline ? SELECT_INLINE_VALUE : SELECT_VALUE"
        ><template v-if="chosenOption?.short"
          ><span :class="SELECT_LONG">{{ chosen }}</span
          ><span :class="SELECT_SHORT">{{ chosenOption.short }}</span></template
        ><template v-else>{{ chosen }}</template></span
      >
      <SelectIcon as-child>
        <ChevronDown :class="inline ? SELECT_INLINE_CHEVRON : SELECT_CHEVRON" aria-hidden="true" />
      </SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        data-slot="ed-listbox"
        position="popper"
        side="bottom"
        :align="inline ? 'start' : 'end'"
        :side-offset="4"
        :collision-boundary="boundary"
        :reference="reference"
        :class="SELECT_LIST"
      >
        <SelectNavScope>
          <SelectViewport :class="SELECT_VIEWPORT">
            <SelectItem
              v-for="option in options"
              :key="option.value"
              data-slot="ed-option"
              data-ring="inset"
              :value="option.value"
              :disabled="option.disabled"
              :class="SELECT_OPTION"
            >
              <SelectItemText :class="SELECT_OPTION_TEXT">{{ option.label }}</SelectItemText>
              <span :class="SELECT_MARK" aria-hidden="true">
                <Check :class="SELECT_MARK_GLYPH" />
              </span>
            </SelectItem>
          </SelectViewport>
        </SelectNavScope>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
