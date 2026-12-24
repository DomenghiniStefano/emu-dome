<script setup lang="ts">
// The action bar fixed at the bottom (Kit `ed-actionbar`): its Buttons in the slot, as wide as each
// other; `note` over them («3 salvataggi scelti · 1,2 MB»). Over the Navigation or at the bottom of
// a sheet, above the system's bar.
import { ACTION_BAR, ACTION_BAR_NOTE } from './variants'

defineProps<{ note?: string }>()
</script>

<template>
  <!-- `data-nav-sticky-foot`: the rows scroll under it, and a step brings the focused one out (nav.ts). -->
  <div data-slot="ed-actionbar" data-nav-sticky-foot :class="ACTION_BAR">
    <p v-if="note" data-slot="ed-actionbar__note" :class="ACTION_BAR_NOTE">{{ note }}</p>
    <slot />
  </div>
</template>
