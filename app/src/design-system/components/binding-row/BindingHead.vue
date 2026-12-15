<script setup lang="ts">
// The column names over a group of BindingRows («Nel gioco · Sul controller», «Azione · Tasto»):
// hidden from a screen reader, the group has its own name.
import { BINDING_HEAD, BINDING_HEAD_KEY } from './variants'

defineProps<{ action: string; binding: string }>()
</script>

<template>
  <div data-slot="ed-bind-head" aria-hidden="true" :class="BINDING_HEAD">
    <span>{{ action }}</span>
    <span :class="BINDING_HEAD_KEY">{{ binding }}</span>
  </div>
</template>
