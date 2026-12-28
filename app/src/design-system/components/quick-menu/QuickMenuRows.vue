<script setup lang="ts">
// A page's settings in the quick menu (`ed-qm__rows`, bundle-aggiunte 727-730): SettingRows with
// no list ground, 20 apart (32 in TV).
import { QM_ROWS } from './variants'
</script>

<template>
  <div data-slot="ed-qm__rows" :class="QM_ROWS"><slot /></div>
</template>
