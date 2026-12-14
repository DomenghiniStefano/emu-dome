<script setup lang="ts">
// A row that leads to another page (Schermi e immagine, Controlli, the backups): its icon, its
// name and a chevron. On the phone's «Altro» (owner, 2026-11-22) also a value before the chevron
// («Slot rapido: 1»), and rows that act instead of leading (no chevron), some staying on
// (`pressed`: «Scambia gli schermi», the lid).
import type { Component } from 'vue'
import { ChevronRight, LoaderCircle } from '@lucide/vue'
import { Card, CardVariant } from '@/design-system-legacy/components/card'

withDefaults(
  defineProps<{
    icon: Component
    label: string
    disabled?: boolean
    /** A value shown before the chevron. */
    value?: string
    /** False: a row that acts here, no chevron. */
    leads?: boolean
    /** A row that stays on: whether it is on now (`aria-pressed`). */
    pressed?: boolean
    /** The action the row started is running: its icon turns (as Button's `loading`). */
    busy?: boolean
  }>(),
  { leads: true, value: undefined, pressed: undefined, busy: false },
)
defineEmits<{ click: [Event] }>()
</script>

<template>
  <Card
    as="button"
    :variant="CardVariant.NavRow"
    :disabled="disabled"
    :selected="pressed"
    :aria-pressed="pressed"
    :aria-busy="busy ? 'true' : undefined"
    class="min-w-legacy-0 gap-legacy-8"
    @click="$emit('click', $event)"
  >
    <span
      class="grid size-legacy-control-sm shrink-0 place-items-center rounded-legacy-control bg-legacy-surface-raised text-legacy-ink-muted"
      aria-hidden="true"
    >
      <component
        :is="busy ? LoaderCircle : icon"
        :size="18"
        :stroke-width="1.75"
        :class="busy && 'animate-legacy-busy-spin'"
      />
    </span>
    <span class="min-w-legacy-0 flex-1 truncate font-legacy-semibold">{{ label }}</span>
    <span v-if="value" class="shrink-0 text-legacy-caption text-legacy-ink-muted tabular-nums">{{
      value
    }}</span>
    <ChevronRight
      v-if="leads"
      :size="16"
      :stroke-width="1.75"
      class="shrink-0 text-legacy-ink-muted"
      aria-hidden="true"
    />
  </Card>
</template>
