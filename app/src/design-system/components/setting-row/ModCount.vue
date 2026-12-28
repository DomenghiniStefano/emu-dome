<script setup lang="ts">
// Ridisegno 2 · 03: how many settings of a category are changed (`ed-modcount`, DS.md «● 2
// modificate»), in `danger` with its dot, under a category's name in the Settings' side list.
// Read as «2 impostazioni modificate». Nothing at 0.
import { useDsTexts } from '@/design-system/lib/texts'
import { MOD_COUNT } from './variants'

defineProps<{ count: number }>()
const texts = useDsTexts()
</script>

<template>
  <span v-if="count > 0" data-slot="ed-modcount" :class="MOD_COUNT">
    <span aria-hidden="true">{{ texts.modCount(count) }}</span>
    <span class="sr-only">{{ texts.modCountName(count) }}</span>
  </span>
</template>
