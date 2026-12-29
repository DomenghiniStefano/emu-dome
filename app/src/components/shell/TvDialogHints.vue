<script setup lang="ts">
// TV: the keys of a page's Dialog («Modifica l'elenco»): «A Scegli · B Indietro» where the shell's
// bar is, above the Dialog's veil, which covers that one. Teleported to the body, where the Dialog
// is.
import { uiMode } from '@/composables/useUiMode'
import TvButtonBar from './TvButtonBar.vue'
import type { TvHint } from './tvHints'

const hints: TvHint[] = [
  { actions: ['confirm'], label: 'tv.hint.choose' },
  { actions: ['back'], label: 'tv.hint.back' },
]
</script>

<template>
  <Teleport v-if="uiMode.tv" to="body">
    <TvButtonBar
      :hints
      on-scrim
      class="fixed right-layout-margin-tv bottom-layout-margin-y-tv justify-end px-0"
    />
  </Teleport>
</template>
