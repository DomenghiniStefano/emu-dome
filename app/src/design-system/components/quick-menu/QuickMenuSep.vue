<script setup lang="ts">
// The line in «Altro» before «Riavvia il gioco», the last row (Kit `ed-qm__sep`).
import { QM_SEP } from './variants'
</script>

<template>
  <hr data-slot="ed-qm__sep" :class="QM_SEP" />
</template>
