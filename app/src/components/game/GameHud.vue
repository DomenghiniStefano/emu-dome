<script setup lang="ts">
// In game there is no interface, except these discreet indicators at the top left: the speed
// when it is not 1× (the one the game reaches when it stays well under it, #256), «In pausa» (L3 + A, menu closed), and the FPS (L3 + Y, F10).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { Speed, Stats } from '@/emu'
import { speedLabel } from '@/i18n/labels'
import { hudSpeed, speedShown } from './session'
import HudChip from './HudChip.vue'

const props = defineProps<{
  speed: Speed
  /** Fast forward held (Tab, or the controller's turbo): `ffSpeed` is shown instead. */
  turboHeld: boolean
  ffSpeed: Speed
  paused: boolean
  /** The emulated FPS, when the counter is on; null: off. */
  fps: number | null
  /** The open game's last stats: the speed it reaches (`hudSpeed`). */
  stats: Pick<Stats, 'speed' | 'measuredSpeed'> | null
}>()
const { t, n } = useI18n()

const speedText = computed(() =>
  speedLabel(hudSpeed(props.turboHeld ? props.ffSpeed : props.speed, props.stats)),
)
</script>

<template>
  <div class="pointer-events-none fixed top-12 left-12 flex gap-6">
    <HudChip v-if="speedShown(turboHeld, speed)" class="tabular-nums">{{ speedText }}</HudChip>
    <HudChip v-if="paused">{{ t('hud.paused') }}</HudChip>
    <HudChip v-if="fps !== null" class="tabular-nums">
      {{ t('hud.fps', { fps: n(fps, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }) }}
    </HudChip>
  </div>
</template>
