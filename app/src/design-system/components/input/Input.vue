<script setup lang="ts">
// A one-line text field (Kit «Input», `ed-input`): a name, a path, a number. One field for every
// use (the old Field, Block, Bare and Palette, and the SearchField). Inside a Field for its label
// and note; the caller's attributes (`id`, `placeholder`, `aria-describedby`, `aria-label`) go to
// the native <input>, so nav.ts lands on it and the arrows stay its caret's.
//
// - `type`: InputType.Text, or InputType.Search (the lens first, a pill; named by its placeholder,
//   which says where it searches: pass the same text as `aria-label`). A search holding text shows
//   «Cancella» (the design system's own text, `useDsTexts`) at its end, and Esc empties it before going anywhere else.
//   InputType.Palette (CommandPalette's): a search drawn large, no edge and no ring; its Esc closes
//   the palette.
// - `icon`: a Lucide icon at the start (a search's lens by default).
// - `invalid`: an error is shown under it (`aria-invalid`; Field gives it).
// - `disabled`: a form's field that cannot be changed now, native `disabled`; the reason in the
//   help line (a value one can read but not change is text, not a field).
// - slots: `before` (an action before the input: the ‹ of a step) and the default one (actions after
//   it: InputAction).
import type { Component, HTMLAttributes } from 'vue'
import { computed, ref } from 'vue'
import { Search, X } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { FIELD_ICON, FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { followInput } from './follow'
import InputAction from './InputAction.vue'
import {
  INPUT_DISABLED,
  INPUT_EL,
  INPUT_PALETTE,
  INPUT_PALETTE_ICON,
  INPUT_SEARCH,
  InputType,
} from './variants'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    type?: InputType
    icon?: Component
    invalid?: boolean
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { type: InputType.Text },
)
const model = defineModel<string>({ default: '' })

const palette = computed(() => props.type === InputType.Palette)
const search = computed(() => props.type === InputType.Search || palette.value)
const lead = computed(() => props.icon ?? (search.value ? Search : undefined))
// The palette has no clear X (the Kit draws none: Esc closes, the phone's arrow goes back).
const clearable = computed(
  () => search.value && !palette.value && !props.disabled && model.value !== '',
)
const input = ref<HTMLInputElement | null>(null)
const texts = useDsTexts()

// The text is read here, not by Vue's `v-model` directive (#169): that one ignores every `input`
// between a `compositionstart` and its `compositionend`. Android's keyboards compose the word at
// the caret, a word typed earlier included, and a search's «Cancella» (or the field emptied any
// other way) is a plain `input` that ends the composition with no `compositionend`: the text stayed
// behind the empty field. Here only the keyboard's own composing steps (`isComposing`) wait for
// the end. TextArea reads its text the same way (`followInput`).
const follow = (e: Event) => followInput(e, text => (model.value = text))

function clear() {
  model.value = ''
  input.value?.focus()
}

// Esc in a search with text empties it, and goes no further (not a page's «back»).
// The palette's Esc is the palette's: it closes.
function escape(e: KeyboardEvent) {
  if (!clearable.value || palette.value) return
  e.preventDefault()
  e.stopPropagation()
  model.value = ''
}
</script>

<template>
  <div
    data-slot="ed-input"
    :data-ring="palette ? undefined : 'field'"
    :data-search="search && !palette ? '' : undefined"
    :class="
      cn(
        fieldBoxVariants({ kind: search ? FieldBoxKind.Search : FieldBoxKind.Text }),
        INPUT_DISABLED,
        search && !palette && INPUT_SEARCH,
        palette && INPUT_PALETTE,
        props.class,
      )
    "
  >
    <component
      :is="lead"
      v-if="lead"
      :class="palette ? INPUT_PALETTE_ICON : FIELD_ICON"
      aria-hidden="true"
    />
    <slot name="before" />
    <input
      ref="input"
      :value="model"
      v-bind="$attrs"
      data-slot="ed-input__el"
      data-ring="inner"
      :type="palette ? InputType.Search : type"
      :disabled="disabled"
      :aria-invalid="invalid ? 'true' : undefined"
      :class="INPUT_EL"
      @input="follow"
      @compositionend="follow"
      @keydown.esc="escape"
    />
    <InputAction v-if="clearable" :icon="X" :label="texts.inputClear" @click="clear" />
    <slot />
  </div>
</template>
