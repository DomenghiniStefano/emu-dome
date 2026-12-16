<script setup lang="ts">
// The quick menu's pages (Kit `ed-qm__pages`): ListItems with their icon and arrow («Schermi e
// immagine», «Controlli»), two per row, one on the phone. With `label` a `nav` named by it; without,
// a plain group («Riavvia il gioco» after the separator).
import { QM_PAGES } from './variants'

defineProps<{ label?: string }>()
</script>

<template>
  <component
    :is="label ? 'nav' : 'div'"
    data-slot="ed-qm__pages"
    :aria-label="label"
    :class="QM_PAGES"
  >
    <slot />
  </component>
</template>
