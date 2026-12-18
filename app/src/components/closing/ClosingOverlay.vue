<script setup lang="ts">
// Closing with a game open (Trello #86), over the app: the game visible behind (no dimming), a
// transparent layer that takes the clicks so nothing else can be used meanwhile. The app closing:
// ClosingStrip, a Snackbar where the Snackbars over the game go (frame r04-g14-chiusura-con-un-
// gioco-aperto-d). Any close (the app's, or a game's to the library under G14) that does not end
// well: ClosingAsk, a Dialog. State in useClosing.ts.
import ClosingAsk from './ClosingAsk.vue'
import ClosingStrip from './ClosingStrip.vue'
import type { ClosingView } from './closing'
import { CLOSING_HOST, CLOSING_SHIELD } from './overlay'

defineProps<{ view: ClosingView }>()
const emit = defineEmits<{ wait: []; closeAnyway: [] }>()
</script>

<template>
  <div v-if="view.status || view.ask" :class="CLOSING_SHIELD" />
  <!-- Always there, so a reader hears the strip's first words. -->
  <div data-slot="ed-snackbar-host" role="status" :class="CLOSING_HOST">
    <ClosingStrip v-if="view.status && !view.ask" :saved="view.status === 'saved'" />
  </div>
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
