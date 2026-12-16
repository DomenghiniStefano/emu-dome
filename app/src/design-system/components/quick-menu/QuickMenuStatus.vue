<script setup lang="ts">
// What a save or a load did, while the app can undo it (Kit `ed-qm__status`, `role="status"`): the
// success icon, `text` («Caricato lo slot 2») and, in the slot, the Low small Button that undoes it
// («Annulla il caricamento»). In the QuickMenuFoot it takes the hints' place in the middle; on the
// phone it sits over the tiles. It stays until the undo is no longer possible.
import { CircleCheck } from '@lucide/vue'
import { QM_STATUS, QM_STATUS_ICON } from './variants'

defineProps<{ text: string }>()
</script>

<template>
  <p data-slot="ed-qm__status" role="status" :class="QM_STATUS">
    <CircleCheck :class="QM_STATUS_ICON" aria-hidden="true" />
    <span>{{ text }}</span>
    <slot />
  </p>
</template>
