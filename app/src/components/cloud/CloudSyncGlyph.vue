<script setup lang="ts">
// G14's glyph (CloudSyncSign): a tick once a push is done, else the cloud pulsing.
import { Check, CloudUpload } from '@lucide/vue'
import type { SyncSign } from './cloud'

defineProps<{ sign: SyncSign }>()
</script>

<template>
  <Check
    v-if="sign === 'pushed'"
    class="text-legacy-success"
    :size="20"
    :stroke-width="1.75"
    aria-hidden="true"
  />
  <!-- The pulse is on the container: the strokes fade together, never overlapping. -->
  <span v-else class="flex animate-legacy-save-pulse text-legacy-ink-muted" aria-hidden="true">
    <CloudUpload :size="20" :stroke-width="1.75" />
  </span>
</template>
