<script setup lang="ts">
// The sync working in the background (Trello #31, G14): a small cloud in the shell's top bar,
// pulsing while saves go up to Google Drive or a sync runs (after a game closed, at start, while a
// game is in the background or open: the moments `cloud.*` turns on), a tick for a moment once a
// push is done. It stays while the Cloud section is open too: one small sign, the same everywhere
// (the section's status line says the same thing in words). It
// takes no clicks and covers nothing: it sits in the bar's row, beside the bell. It replaces the
// strip at the bottom of the window, which covered the phone's tab bar. Its words are for
// assistive technology only.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, CloudUpload } from '@lucide/vue'
import { syncSign, type SyncSign } from './cloud'
import { cloud } from './cloudState'

const { t } = useI18n()
const sign = computed(() => syncSign(cloud.progress, cloud.pushed))

const WORDS: Record<SyncSign, string> = {
  pushing: 'cloud.push.busy',
  syncing: 'cloud.status.syncing',
  pushed: 'cloud.push.done',
}
</script>

<template>
  <span v-if="sign" class="grid size-control flex-none place-items-center" role="status">
    <Check
      v-if="sign === 'pushed'"
      class="text-success"
      :size="20"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <!-- The pulse is on the container: the strokes fade together, never overlapping. -->
    <span v-else class="flex animate-save-pulse text-ink-muted" aria-hidden="true">
      <CloudUpload :size="20" :stroke-width="1.75" />
    </span>
    <span class="sr-only">{{ t(WORDS[sign]) }}</span>
  </span>
</template>
