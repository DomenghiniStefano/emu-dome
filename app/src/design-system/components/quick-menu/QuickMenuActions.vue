<script setup lang="ts">
// The actions for the chosen slot (Kit `ed-qm__actions`): two Medium of the same width, «Carica
// dallo slot 2» and «Salva nello slot 2» (the tail in a QuickMenuShort, left out on the phone).
import { QM_ACTIONS } from './variants'
</script>

<template>
  <div data-slot="ed-qm__actions" :class="QM_ACTIONS">
    <slot />
  </div>
</template>
