<script setup lang="ts">
// What a closed Select shows, the same in its two triggers (the list's and the sheet's): the
// chosen option's name, its short name on the phone where it has one (Ridisegno 07), and the
// chevron; in a sentence (`inline`) the text's size and colour.
import { ChevronDown } from '@lucide/vue'
import type { SelectOption } from './select'
import {
  SELECT_CHEVRON,
  SELECT_INLINE_CHEVRON,
  SELECT_INLINE_VALUE,
  SELECT_LONG,
  SELECT_SHORT,
  SELECT_VALUE,
} from './variants'

defineProps<{ option: SelectOption | undefined; inline: boolean }>()
</script>

<template>
  <span :class="inline ? SELECT_INLINE_VALUE : SELECT_VALUE"
    ><template v-if="option?.short"
      ><span :class="SELECT_LONG">{{ option.label }}</span
      ><span :class="SELECT_SHORT">{{ option.short }}</span></template
    ><template v-else>{{ option?.label ?? '' }}</template></span
  >
  <ChevronDown :class="inline ? SELECT_INLINE_CHEVRON : SELECT_CHEVRON" aria-hidden="true" />
</template>
