<script setup lang="ts">
// Closing with a game open (Trello #86), over the app: a transparent layer that takes the clicks so
// nothing else can be used meanwhile (G14's scene, GameFlowOverlays, shows the steps, also when the
// app closes: package a04-018 in place of the old «Salvataggio in corso» Snackbar). Any close that
// does not end well: ClosingAsk, a Dialog over the scene. State in useClosing.ts.
import ClosingAsk from './ClosingAsk.vue'
import type { ClosingView } from './closing'
import { CLOSING_SHIELD } from './overlay'

defineProps<{ view: ClosingView }>()
const emit = defineEmits<{ wait: []; closeAnyway: [] }>()
</script>

<template>
  <div v-if="view.quitting || view.ask" :class="CLOSING_SHIELD" />
  <!-- Keyed by the question: a new one opens afresh and its first action takes the focus. -->
  <ClosingAsk
    v-if="view.ask"
    :key="view.ask.kind"
    :ask="view.ask"
    :answering="view.answering"
    @wait="emit('wait')"
    @close-anyway="emit('closeAnyway')"
  />
</template>
