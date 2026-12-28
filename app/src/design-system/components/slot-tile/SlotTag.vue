<script setup lang="ts">
// A slot's tag (DS.md §4, `ed-tag`): «Rapido» (`Quick`, full and neutral, with the bolt: a lasting
// property) or the automatic slot's interval («Ogni 5 min», `Auto`, faint; a thread on the chosen
// row). The words are the screen's.
import { Zap } from '@lucide/vue'
import { SLOT_TAG_ICON, SlotTagKind, slotTagVariants } from './variants'

withDefaults(defineProps<{ kind?: SlotTagKind }>(), { kind: SlotTagKind.Auto })
</script>

<template>
  <span data-slot="ed-tag" :data-tag="kind" :class="slotTagVariants({ kind })"
    ><Zap v-if="kind === SlotTagKind.Quick" :class="SLOT_TAG_ICON" aria-hidden="true" /><slot
  /></span>
</template>
