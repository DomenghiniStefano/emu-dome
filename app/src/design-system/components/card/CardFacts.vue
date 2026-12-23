<script setup lang="ts">
// A data card's facts (Kit «Card», `ed-facts`): only those the file has, label and value.
import { cn } from '@/design-system/lib/cn'
import type { CardFact } from './types'
import { FACTS, FACT_CODE, FACT_LABEL, FACT_VALUE } from './variants'

defineProps<{ facts: CardFact[] }>()
</script>

<template>
  <dl data-slot="ed-facts" :class="FACTS">
    <template v-for="fact in facts" :key="fact.label">
      <dt :class="FACT_LABEL">{{ fact.label }}</dt>
      <dd :class="cn(FACT_VALUE, fact.code && FACT_CODE)">{{ fact.value }}</dd>
    </template>
  </dl>
</template>
