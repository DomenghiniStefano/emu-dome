<script setup lang="ts">
// The quick menu's foot (Kit `ed-qm__foot`), always in sight at the bottom while the panel scrolls
// under it: «Chiudi il gioco» (Medium, the power icon), the ButtonBar's hints (none at the first
// level; «Esc / B Indietro» in the pages) or a QuickMenuStatus, «Riprendi il gioco» (the High, its
// key inside). On the phone two buttons of the same width, no hints.
import { QM_FOOT } from './variants'
</script>

<template>
  <!-- `data-nav-sticky-foot`: the rows scroll under it, and ↓ still reaches them (nav.ts). -->
  <div data-slot="ed-qm__foot" data-nav-sticky-foot :class="QM_FOOT">
    <slot />
  </div>
</template>
