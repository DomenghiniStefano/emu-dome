<script setup lang="ts">
// The sync working in the background (Trello #31, G14): a small cloud in the shell's top bar,
// pulsing while saves go up to Google Drive or a sync runs (after a game closed, at start, while a
// game is in the background or open: the moments `cloud.*` turns on), a tick for a moment once a
// push is done (syncGlyph.ts). It stays while the Cloud section is open too: one small sign, the
// same everywhere (the section's status card says the same thing in words). It covers nothing: it
// sits in the bar's row, beside the bell, the bell's size. On the desktop it takes no clicks, its
// words for assistive technology only (a live region); on the phone a tap opens what moves
// (CloudSyncSheet, #212), which stays open after the sign goes: a Low icon Button named with them.
import { computed, ref } from 'vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import CloudSyncSheet from './CloudSyncSheet.vue'
import { syncSign, type SyncSign } from './cloud'
import { cloud } from './cloudState'
import { syncGlyph } from './syncGlyph'
import { SIGN, SIGN_ICON, SR } from './variants'

const { t } = useI18n()
const layout = useDeviceLayout()
const sign = computed(() => syncSign(cloud.progress, cloud.pushed))
const sheet = ref(false)

const WORDS: Record<SyncSign, MessageKey> = {
  pushing: 'cloud.push.busy',
  syncing: 'cloud.status.syncing',
  pushed: 'cloud.push.done',
}
</script>

<template>
  <template v-if="sign">
    <Button
      v-if="layout.touchDensity.value"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Medium"
      :icon="syncGlyph(sign)"
      :label="t(WORDS[sign])"
      aria-haspopup="dialog"
      @click="sheet = true"
    />
    <span v-else :class="SIGN" role="status">
      <component :is="syncGlyph(sign)" :class="SIGN_ICON" aria-hidden="true" />
      <span :class="SR">{{ t(WORDS[sign]) }}</span>
    </span>
  </template>
  <CloudSyncSheet v-if="sheet" @close="sheet = false" />
</template>
