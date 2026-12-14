<script setup lang="ts">
// A device on C01: its icon, name and state, and «In uso» on the controller the section starts
// on. One of the devices' radio group: choosing it sets what the rest of C01 shows.
import type { Component } from 'vue'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system-legacy/components/badge'

defineProps<{
  icon: Component
  name: string
  detail: string
  chosen: boolean
  /** «In uso», when given. */
  badge?: string
}>()
</script>

<template>
  <Card
    as="button"
    :variant="CardVariant.ChoiceQuiet"
    :selected="chosen"
    role="radio"
    :aria-checked="chosen"
    class="flex-row items-center gap-legacy-8"
  >
    <span
      class="grid size-legacy-control-lg flex-none place-items-center rounded-legacy-control bg-legacy-surface-raised text-legacy-success"
      aria-hidden="true"
    >
      <component :is="icon" :size="22" :stroke-width="1.75" />
    </span>
    <span class="flex min-w-legacy-0 flex-1 flex-col">
      <span class="truncate font-legacy-semibold">{{ name }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted">{{ detail }}</span>
    </span>
    <Badge v-if="badge" :variant="BadgeVariant.Success" :size="BadgeSize.Pill">{{ badge }}</Badge>
  </Card>
</template>
