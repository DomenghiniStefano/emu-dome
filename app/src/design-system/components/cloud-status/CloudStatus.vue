<script setup lang="ts">
// The Cloud's state (package DS.md §4 «AppShell», `ed-cloud`): a Low IconButton that opens
// Impostazioni › Cloud (the caller's click), named with the state («Cloud: sincronizzato oggi alle
// 11:06»: `detail`, the app's words for when, else the state's own). Its place: the phone's Library
// bar, last on the right; the desktop's top bar before the bell (the shell's `end`); in TV a label
// beside the controller's name, never focused (the button is not drawn there). Not shown at all
// without a connected Cloud: the caller leaves it out.
//
// The caller's attributes (`size`, the click) go on the Button.
import { computed } from 'vue'
import { CloudAlert, CloudCheck, CloudOff, CloudSync } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
// TV's label is drawn as the controller's name beside it (`ed-shell__device ed-cloud`).
import { SHELL_DEVICE, SHELL_DEVICE_ICON } from '@/design-system/components/app-shell/variants'
import { CLOUD_ATTENTION, CLOUD_BUTTON, CLOUD_SYNC, CloudState } from './variants'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  state: CloudState
  /** The state in words for the accessible name, after «Cloud: » («sincronizzato oggi alle
   * 11:06»); the state's own words without it. */
  detail?: string
}>()

const ICONS = {
  [CloudState.Ok]: CloudCheck,
  [CloudState.Sync]: CloudSync,
  [CloudState.Offline]: CloudOff,
  [CloudState.Attention]: CloudAlert,
} as const

const texts = useDsTexts()
const name = computed(() =>
  texts.value.cloudName.replace('{state}', props.detail ?? texts.value.cloudState[props.state]),
)
const look = computed(() =>
  cn(
    props.state === CloudState.Attention && CLOUD_ATTENTION,
    props.state === CloudState.Sync && CLOUD_SYNC,
  ),
)
</script>

<template>
  <Button
    v-bind="$attrs"
    :data-state="state"
    :emphasis="ButtonEmphasis.Low"
    :icon="ICONS[state]"
    :label="name"
    :class="cn(CLOUD_BUTTON, look)"
  />
  <span data-slot="ed-cloud" :data-state="state" :class="cn(SHELL_DEVICE, look)">
    <component :is="ICONS[state]" :class="SHELL_DEVICE_ICON" aria-hidden="true" />
    <span>{{ texts.cloudLabel[state] }}</span>
  </span>
</template>
