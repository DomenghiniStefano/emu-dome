<script setup lang="ts">
// Ridisegno 2 · 03: a part inside a block (`ed-block__sub` + `ed-block__subtitle`, DS.md: the
// backups inside «Salvataggio del gioco»): an h3 with its note, then its content, which the slot
// names by the subtitle (`titleId`, for a List's `aria-labelledby`).
import { useId } from 'vue'
import { BLOCK_NOTE, BLOCK_SUB, BLOCK_SUBTITLE } from './variants'

defineProps<{ title: string; note?: string }>()
const titleId = useId()
</script>

<template>
  <div data-slot="ed-block__sub" :class="BLOCK_SUB">
    <h3 :id="titleId" data-slot="ed-block__subtitle" :class="BLOCK_SUBTITLE">{{ title }}</h3>
    <p v-if="note" data-slot="ed-block__note" :class="BLOCK_NOTE">{{ note }}</p>
  </div>
  <slot :title-id="titleId" />
</template>
