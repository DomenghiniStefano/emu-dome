<script setup lang="ts">
// One of the base's commands (`ed-qm__actions > .ed-btn`, bundle-aggiunte 657-663): a Medium with
// its icon, its name and, under it, the slot it acts on (`note`, «Slot 1 · ieri, 13:15», «Sullo
// slot 1»), which wraps and is never cut. The key that does the same in the slot (a Kbd). The
// caller's attributes go on the Button (`aria-label`, `disabled`, `busy`, `aria-keyshortcuts`).
import type { Component } from 'vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { QM_ACTION, QM_ACTION_TEXTS, QM_NOTE } from './variants'

defineProps<{ icon: Component; label: string; note?: string }>()
</script>

<template>
  <Button :emphasis="ButtonEmphasis.Medium" :icon="icon" :class="QM_ACTION">
    <span :class="QM_ACTION_TEXTS"
      ><span>{{ label }}</span
      ><span v-if="note" data-slot="ed-qm__note" :class="QM_NOTE">{{ note }}</span></span
    >
    <slot />
  </Button>
</template>
