<script setup lang="ts">
// The tail of a label the phone leaves out (Kit `ed-qm__short`): «Carica<QuickMenuShort> dallo
// slot 2</QuickMenuShort>» is «Carica» on the phone, where the check says which slot.
import { QM_SHORT } from './variants'
</script>

<template>
  <span data-slot="ed-qm__short" :class="QM_SHORT"><slot /></span>
</template>
