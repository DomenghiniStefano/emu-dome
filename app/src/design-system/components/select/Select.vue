<script setup lang="ts">
// One option from a list too long for a Segmented, or whose names are long (Kit «Select»): the
// language, the audio device, the core. On Reka's Select: the field (`role="combobox"`) shows the
// chosen option's name; A or Enter opens the list (nav.ts sends A as Enter to it), which owns every
// arrow while open; closed, the keyboard's up / down are nav.ts's steps as the d-pad's (taken here
// before Reka, which would open it on them); A chooses and closes, B closes it without choosing
// (SelectNavScope), the focus back on the field. `form`: a field of its own (`Field`, named by its Field's label through
// `labelledby`) or a choice inside a sentence or a title (`Inline`).
// `sheet` (Ridisegno 25g, Kit Select «Telefono»): the field opens the phone's sheet of radios
// (SelectSheet, named by `title`, required with it) instead of the list; the caller says where
// (the Settings rows on the phone). Unavailable, it does not open. With `form` `Row` it is the
// Kit's phone row: the row around it draws the name and the value under it, the Select only the
// ⌄ at the right, as it opens a choice (DS.md «Segni in coda alla riga»; › opens a page)
// (SettingRow `chosen`, `as="label"`: a press anywhere on the row opens it).
// A long name is cut in the field and whole in its title. Attributes (`id`, `aria-describedby`)
// go to the field.
import type { HTMLAttributes } from 'vue'
import { computed, ref, useTemplateRef, watchEffect } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectViewport,
} from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import { dispatchNav, keyToNav } from '@/nav'
import SelectNavScope from './SelectNavScope.vue'
import SelectSheet from './SelectSheet.vue'
import SelectValue from './SelectValue.vue'
import type { SelectOption } from './select'
import {
  SELECT_LIST,
  SELECT_MARK,
  SELECT_MARK_GLYPH,
  SELECT_OPTION,
  SELECT_OPTION_TEXT,
  SELECT_ROW_CHEVRON,
  SELECT_VIEWPORT,
  SelectForm,
  selectVariants,
} from './variants'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    {
      options: readonly SelectOption[]
      form?: SelectForm
      /** The id of the label that names it (Field's `labelId`). */
      labelledby?: string
      disabled?: boolean
      class?: HTMLAttributes['class']
      /** A line under the sheet's title (a11-214). */
      note?: string
    } & (
      | { sheet?: false; title?: undefined }
      /** Open the phone's sheet of radios, not the list, named by `title` (the row's name). */
      | { sheet: true; title: string }
    )
  >(),
  { form: SelectForm.Field },
)
const model = defineModel<string>({ required: true })
// The type asks for the title with the sheet; a caller that passes `sheet` as a boolean it
// computes gets here (a sheet with no name is a nameless dialog and radiogroup).
watchEffect(() => {
  if (!import.meta.env.DEV) return
  if (props.sheet && !props.title) throw new Error('Select: `sheet` needs a `title`')
  if (props.form === SelectForm.Row && !props.sheet) throw new Error('Select: `Row` is a sheet')
})

const inline = computed(() => props.form === SelectForm.Inline)
const row = computed(() => props.form === SelectForm.Row)
const chosenOption = computed(() => props.options.find(o => o.value === model.value))
const chosen = computed(() => chosenOption.value?.label ?? '')

// The field in CSS px, so the list lands under it at any interface scale, and the window as the
// edge it is kept inside (lib/zoomed.ts).
const boundary = zoomedBoundary()
const trigger = useTemplateRef<{ $el: HTMLElement }>('trigger')
const reference = computed(() => (trigger.value ? zoomedReference(trigger.value.$el) : undefined))

// Closed, the keyboard's up / down: a step of nav.ts (keyToNav read before preventDefault).
function upDown(e: KeyboardEvent) {
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return
  if ((e.currentTarget as HTMLElement).getAttribute('aria-expanded') === 'true') return
  const action = keyToNav(e)
  e.preventDefault()
  e.stopPropagation()
  if (action) dispatchNav(action)
}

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
      :data-slot="row ? 'ed-select-row' : 'ed-select'"
      :data-ring="row ? 'inner' : ''"
      aria-haspopup="dialog"
      :aria-expanded="sheetOpen"
      :aria-labelledby="labelledby"
      :aria-disabled="disabled ? 'true' : undefined"
      :data-disabled="disabled ? '' : undefined"
      :title="inline || row ? undefined : chosen"
      :class="cn(selectVariants({ form }), props.class)"
      @click.capture="openSheet"
    >
      <ChevronDown v-if="row" :class="SELECT_ROW_CHEVRON" aria-hidden="true" />
      <SelectValue v-else :option="chosenOption" :inline />
    </button>
    <SelectSheet v-model="model" v-model:open="sheetOpen" :title="title ?? ''" :note :options />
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
      @keydown.capture="upDown"
    >
      <SelectValue :option="chosenOption" :inline />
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
