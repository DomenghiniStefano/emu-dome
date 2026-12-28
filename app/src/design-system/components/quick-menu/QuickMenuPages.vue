<script setup lang="ts">
// The quick menu's pages (Kit `ed-qm__pages`): ListItems with their icon and arrow («Tutti gli
// slot», «Schermi e immagine»), as a `nav` named by `label`; without, a plain group.
// Ridisegno 2 · 10 (`layout`, bundle-aggiunte 702-718): on the tonal veil, `row` one row of 3 or 4
// vertical cards (the phone, upright and on its side; a ListItem's `sub` is the line under its
// title), `list` one per row (the side panel).
// Without `layout` the older look (two per row on the ink veil, one on the phone).
import { qmPagesVariants, QM_PAGES, type QmPagesLayout } from './variants'

defineProps<{ label?: string; layout?: QmPagesLayout }>()
</script>

<template>
  <component
    :is="label ? 'nav' : 'div'"
    data-slot="ed-qm__pages"
    :aria-label="label"
    :class="layout ? qmPagesVariants({ layout }) : QM_PAGES"
  >
    <slot />
  </component>
</template>
