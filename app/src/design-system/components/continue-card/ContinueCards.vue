<script setup lang="ts">
// «Continua a giocare»'s row of ContinueCards (Kit `ed-continues`), the most recent first: on the
// desktop, with two or more, the first takes the scene and the others follow as rows; on the phone
// a row that scrolls sideways; in TV four columns.
import { CONTINUES } from './variants'
</script>

<template>
  <div data-slot="ed-continues" :class="CONTINUES"><slot /></div>
</template>
