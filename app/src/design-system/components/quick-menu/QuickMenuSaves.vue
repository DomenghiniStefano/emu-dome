<script setup lang="ts">
// TV's first level, in the wide panel (Kit `ed-qm__saves`): the slots' row and, beside it in a column
// of 480, the QuickMenuActions (Carica, Salva) one under the other. Outside TV it lays nothing out.
import { QM_SAVES } from './variants'
</script>

<template>
  <div data-slot="ed-qm__saves" :class="QM_SAVES">
    <slot />
  </div>
</template>
