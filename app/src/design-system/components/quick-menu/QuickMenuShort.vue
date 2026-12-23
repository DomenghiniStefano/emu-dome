<script setup lang="ts">
// The tail of a label the phone leaves out (Kit `ed-qm__short`): «Carica <QuickMenuShort>dallo
// slot 2</QuickMenuShort>» is «Carica» on the phone, where the check says which slot. The space goes
// before it (Vue drops one at the start of a slot), and in a Button it goes in one span with the
// words before it: the Button's label is a flex row whose gap would stand in for the space.
import { QM_SHORT } from './variants'
</script>

<template>
  <span data-slot="ed-qm__short" :class="QM_SHORT"><slot /></span>
</template>
