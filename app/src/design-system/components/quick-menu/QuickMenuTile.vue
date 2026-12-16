<script setup lang="ts">
// A tile of the phone's first level (Kit `ed-qm__actions--tiles`): a Button with its icon on top,
// the name and «Slot N» (`note`) under it; on the phone a row 64 tall. `high`: «Riprendi», the
// menu's one High, a pill across the row under the others.
import type { Component } from 'vue'
import { computed } from 'vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { QM_TILE_NOTE, QM_TILE_TEXTS, qmTileVariants } from './variants'

const props = defineProps<{ icon: Component; label: string; note?: string; high?: boolean }>()
const emphasis = computed(() => (props.high ? ButtonEmphasis.High : ButtonEmphasis.Medium))
</script>

<template>
  <Button :emphasis="emphasis" :icon="icon" :class="qmTileVariants({ high })">
    <span :class="QM_TILE_TEXTS">
      <span>{{ label }}</span>
      <span v-if="note" data-slot="ed-qm__note" :class="QM_TILE_NOTE">{{ note }}</span>
    </span>
  </Button>
</template>
