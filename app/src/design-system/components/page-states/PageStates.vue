<script setup lang="ts">
// What a page says while it fills up or something is wrong (Kit «PageStates», `ed-pagestate`): it
// has no parts of its own. This is the column its Banners stand in above the content, 8 apart, in
// this order: the scan or its summary, then each folder that cannot be reached; each Banner is
// `role="status"` (Banner's own). An empty page is an EmptyState instead (PATTERNS «Stati vuoti,
// attesa, errori»); the Kit section shows the library's and the saves' cases.
import { PAGE_STATES } from './variants'
</script>

<template>
  <div data-slot="ed-pagestate" :class="PAGE_STATES"><slot /></div>
</template>
