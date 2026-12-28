<script setup lang="ts">
// TV: the keys of a Dialog over the quick menu (a06-044, `ed-qm-dialog-hints`): «A Scegli · B
// Annulla» at the foot of the menu's side panel, above the Dialog's veil, which would blur the
// menu's own bar. Teleported to the body, where the Dialog is.
import TvButtonBar from '@/components/shell/TvButtonBar.vue'
import type { TvHint } from '@/components/shell/tvHints'
import { uiMode } from '@/composables/useUiMode'

const hints: TvHint[] = [
  { actions: ['confirm'], label: 'tv.hint.choose' },
  { actions: ['back'], label: 'qm.cancel' },
]
</script>

<template>
  <Teleport v-if="uiMode.tv" to="body">
    <TvButtonBar
      :hints
      on-scrim
      class="fixed right-0 bottom-layout-margin-y-tv w-(--qm-drawer-w) justify-center px-0"
    />
  </Teleport>
</template>
