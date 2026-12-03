<script setup lang="ts">
// A text input. A native <input>, so nav.ts finds it (FOCUSABLE) and the keyboard types into it;
// `v-model` is its text, updated on every keystroke. A field that saves only when left (a
// setting) listens to `change` instead, which falls through to the <input>.
//
// The text is read here, not by Vue's `v-model` directive (#169): that one ignores every `input`
// between a `compositionstart` and its `compositionend`. Android's keyboards compose the word at
// the caret, a word typed earlier included, and a search field's «×» empties the field with a
// plain `input` that ends the composition with no `compositionend`: the text stayed behind the
// empty field. Here only the keyboard's own composing steps (`isComposing`) wait for the end.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import type { InputVariant } from './variants'
import { inputVariants } from './variants'

const props = defineProps<{ variant?: InputVariant; class?: HTMLAttributes['class'] }>()
const model = defineModel<string>()

/** A step the keyboard takes inside a composition: its text comes with `compositionend`. */
const composing = (e: Event) => e instanceof InputEvent && e.isComposing

function follow(e: Event) {
  if (composing(e)) return
  model.value = (e.target as HTMLInputElement).value
}
</script>

<template>
  <input
    :value="model"
    data-slot="input"
    :data-variant="variant"
    :class="cn(inputVariants({ variant }), props.class)"
    @input="follow"
    @compositionend="follow"
  />
</template>
