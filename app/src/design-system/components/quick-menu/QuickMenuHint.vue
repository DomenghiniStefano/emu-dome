<script setup lang="ts">
// A speed's multiplier after its name in the quick menu's Segmented («Veloce<QuickMenuHint>4×
// </QuickMenuHint>», Kit `.ed-qm .ed-seg__opt small`): at the caption's weight, tabular figures,
// on a line of its own under the name (and the tick) on the phone, fainter on the chosen option.
import { QM_HINT } from './variants'
</script>

<template>
  <small data-slot="ed-qm__hint" :class="QM_HINT"><slot /></small>
</template>
