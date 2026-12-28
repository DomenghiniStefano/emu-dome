<script setup lang="ts">
// Ridisegno 16: a field of several lines (not a Kit name: the Kit draws only the one-line Input).
// The text Input's box (`outline` edge, `tonal`, the density's radius and body text), as tall as
// `rows` lines, the density's padding all round; the game details' cheat code, one code per line.
// Inside a Field for its label and note; the caller's attributes go to the native <textarea>, so
// nav.ts lands on it and the arrows stay its caret's.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { followInput } from './follow'
import { INPUT_DISABLED, TEXTAREA, TEXTAREA_CODE, TEXTAREA_EL, TEXTAREA_TEXT } from './variants'

defineOptions({ inheritAttrs: false })

// Ridisegno 2 · 03: the package's `ed-input--multiline` (at least 96 · 128 · 200 tall, growing with
// its text); `code`: `ed-input--code`, a cheat's code in the mono face.
const props = withDefaults(
  defineProps<{
    code?: boolean
    rows?: number
    invalid?: boolean
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { rows: 3 },
)
const model = defineModel<string>({ default: '' })
// Read here, not by `v-model`, as Input's text (#169, follow.ts).
const follow = (e: Event) => followInput(e, text => (model.value = text))
</script>

<template>
  <div
    data-slot="ed-input"
    data-ring="field"
    :data-code="code ? '' : undefined"
    :class="
      cn(fieldBoxVariants({ kind: FieldBoxKind.Text }), TEXTAREA, INPUT_DISABLED, props.class)
    "
  >
    <textarea
      :value="model"
      v-bind="$attrs"
      data-slot="ed-input__el"
      data-ring="inner"
      :rows="rows"
      :disabled="disabled"
      :aria-invalid="invalid ? 'true' : undefined"
      :class="cn(TEXTAREA_EL, code ? TEXTAREA_CODE : TEXTAREA_TEXT)"
      @input="follow"
      @compositionend="follow"
    />
  </div>
</template>
