<script setup lang="ts">
// One side of a save conflict (Kit «SaveConflict», `ed-conflict__side`): where it comes from
// («Questo computer», «Questo telefono», «Questa TV» for the device in use, the other device's name),
// «Più recente» on the newer one, the facts on the same lines as the other side's (Salvato, Tempo di
// gioco with «—» when not known, Dimensione), and «Tieni questa», a Medium with the check: no side
// is the High, so the choice does not lean. Its accessible name starts with the visible words:
// «Tieni questa: Questo computer».
import { Check } from '@lucide/vue'
import { Badge } from '@/design-system/components/badge'
import { Button } from '@/design-system/components/button'
import type { CardFact } from '@/design-system/components/card'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  CONFLICT_FACT_LABEL,
  CONFLICT_FACT_VALUE,
  CONFLICT_FACTS,
  CONFLICT_HEAD,
  CONFLICT_KEEP,
  CONFLICT_NAME,
  CONFLICT_SIDE,
} from './variants'

defineProps<{
  name: string
  newest?: boolean
  facts: CardFact[]
  /** Ridisegno 23: its choice is being sent (the Cloud's Drive call): «Tieni questa» turns. */
  busy?: boolean
  /** Ridisegno 23: the other side's choice is being sent: this one waits. */
  disabled?: boolean
}>()
const emit = defineEmits<{ keep: [] }>()
const texts = useDsTexts()
</script>

<template>
  <section data-slot="ed-conflict__side" :class="CONFLICT_SIDE">
    <div data-slot="ed-conflict__head" :class="CONFLICT_HEAD">
      <h3 data-slot="ed-conflict__name" :class="CONFLICT_NAME">{{ name }}</h3>
      <Badge v-if="newest">{{ texts.conflictNewest }}</Badge>
    </div>
    <dl data-slot="ed-facts" :class="CONFLICT_FACTS">
      <template v-for="fact in facts" :key="fact.label">
        <dt :class="CONFLICT_FACT_LABEL">{{ fact.label }}</dt>
        <dd :class="CONFLICT_FACT_VALUE">{{ fact.value }}</dd>
      </template>
    </dl>
    <Button
      :icon="Check"
      :class="CONFLICT_KEEP"
      :aria-label="texts.conflictKeepName.replace('{name}', name)"
      :busy
      :disabled
      @click="emit('keep')"
      >{{ texts.conflictKeep }}</Button
    >
  </section>
</template>
