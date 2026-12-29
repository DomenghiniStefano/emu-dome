<script setup lang="ts">
// The way back of an inner page (package DS.md §4 «AppShell», `ed-appbar__back`): a tonal IconButton,
// a circle in `surface-high` with the arrow, named «Indietro» (or the caller's `label`: the phone's
// search says «Chiudi la ricerca»). Back is navigation: it takes to the page before as it was, and
// undoes nothing (DS.md §3 «Indietro è navigazione»). Not drawn in TV, where B goes back. A native
// <button>, so nav.ts reaches it and clicks it on `confirm`.
import { computed } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { APPBAR_BACK, APPBAR_BACK_ICON } from './variants'

const props = defineProps<{ label?: string }>()
const emit = defineEmits<{ back: [] }>()
const texts = useDsTexts()
const name = computed(() => props.label ?? texts.value.appbarBack)
</script>

<template>
  <button
    type="button"
    data-slot="ed-appbar__back"
    data-ring
    :aria-label="name"
    :class="APPBAR_BACK"
    @click="emit('back')"
  >
    <ArrowLeft :class="APPBAR_BACK_ICON" aria-hidden="true" />
  </button>
</template>
