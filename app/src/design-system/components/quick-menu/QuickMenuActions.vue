<script setup lang="ts">
// The actions for the chosen slot (Kit `ed-qm__actions`): two Medium of the same width, «Carica
// dallo slot 2» and «Salva nello slot 2» (the tail in a QuickMenuShort, left out on the phone).
// `tiles` (`ed-qm__actions--tiles`): the phone's first level, QuickMenuTile in it (Carica · Salva ·
// Riprendi).
import { qmActionsVariants } from './variants'

defineProps<{ tiles?: boolean }>()
</script>

<template>
  <div
    data-slot="ed-qm__actions"
    :data-tiles="tiles ? '' : undefined"
    :class="qmActionsVariants({ tiles })"
  >
    <slot />
  </div>
</template>
