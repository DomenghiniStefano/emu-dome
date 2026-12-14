<script setup lang="ts">
// One line with a turning icon, for what the Cloud section is still reading (the games on Drive,
// the sign-in state): nothing to measure, so no bar.
import { LoaderCircle } from '@lucide/vue'
import { Card } from '@/design-system-legacy/components/card'

defineProps<{ text: string }>()
</script>

<template>
  <Card class="flex-row items-center gap-legacy-8 text-legacy-ink-muted" role="status">
    <LoaderCircle
      class="animate-legacy-busy-spin"
      :size="18"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <span>{{ text }}</span>
  </Card>
</template>
