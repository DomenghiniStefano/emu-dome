<script setup lang="ts">
// A group's label in a Popover's or a Dialog's body (Kit `ed-group-label`): «Ordina per»,
// «Mostra». A choice after it is named by it (`id`, its `aria-labelledby`).
import { GROUP_LABEL } from './variants'
</script>

<template>
  <p data-slot="ed-group-label" :class="GROUP_LABEL"><slot /></p>
</template>
