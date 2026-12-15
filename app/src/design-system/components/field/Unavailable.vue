<script setup lang="ts">
// A control that cannot be used now and why, right under it (Kit `ed-unavail`, PATTERNS «Non
// disponibile»): the control in the slot, `aria-disabled` and tied with `aria-describedby` to the
// reason's id, which the slot gets; the reason at full opacity, a plain note (a fact: «Nessun gioco
// Nintendo 3DS nella libreria.») or the warning with its triangle (a fault to fix).
import { useId } from 'vue'
import FieldNote from './FieldNote.vue'
import { NoteTone, UNAVAILABLE } from './variants'

withDefaults(defineProps<{ reason: string; tone?: NoteTone }>(), { tone: NoteTone.Help })

const reasonId = useId()
</script>

<template>
  <div data-slot="ed-unavail" :class="UNAVAILABLE">
    <slot :reason-id="reasonId" />
    <FieldNote :id="reasonId" :tone="tone">{{ reason }}</FieldNote>
  </div>
</template>
