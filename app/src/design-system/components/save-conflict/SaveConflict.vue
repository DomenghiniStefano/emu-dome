<script setup lang="ts">
// Two versions of the same save (Kit «SaveConflict», `ed-conflict ed-conflict--noshot`): its two
// SaveConflictSide in the slot, side by side, on the phone one under the other. It goes in the body
// of a wide Dialog («Due versioni del salvataggio di …», «Decidi dopo» Low as the safe way out and
// the first focus: the screen's).
import { CONFLICT } from './variants'
</script>

<template>
  <div data-slot="ed-conflict" data-conflict="noshot" :class="CONFLICT">
    <slot />
  </div>
</template>
