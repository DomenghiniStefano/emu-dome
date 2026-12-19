<script setup lang="ts">
// What to press for a shortcut, as Kbds (Screens r09-c01, r09-c03): each alternative a row of keys
// pressed together with no «+» between them (Kit «Kbd»: KbdRow).
import type { TesterKey } from '@/design-system/components/tester-card'
import { Kbd, KbdRow } from '@/design-system/components/kbd'

defineProps<{ keys: TesterKey[][] }>()
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-2">
    <KbdRow v-for="(alt, i) in keys" :key="i">
      <Kbd v-for="k in alt" :key="k.id" :shape="k.shape" :icon="k.icon" :label="k.label">{{
        k.label
      }}</Kbd>
    </KbdRow>
  </span>
</template>
