<script setup lang="ts">
// In game there is no interface, except these discreet indicators at the top left: the speed
// when it is not 1× (the one the game reaches when it stays well under it, #256), «In pausa» (L3 + A, menu closed), «Riavvolgimento» while rewind plays back, the FPS (L3 + Y, F10),
// and «Coperchio chiuso» while the DS lid is closed (#394; it opens again from the quick menu, L3 + Select or the keyboard).
import { computed } from 'vue'
import { Laptop, Rewind } from '@lucide/vue'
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
  /** Rewind is playing back (menu closed). */
  rewinding: boolean
  /** The DS lid is closed (menu closed). */
  lidClosed: boolean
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
  <div class="pointer-events-none fixed top-legacy-12 left-legacy-12 flex gap-legacy-6">
    <HudChip v-if="speedShown(turboHeld, speed)" class="tabular-nums">{{ speedText }}</HudChip>
    <HudChip v-if="paused">{{ t('hud.paused') }}</HudChip>
    <HudChip v-if="rewinding" class="gap-legacy-4">
      <Rewind :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('hud.rewinding') }}
    </HudChip>
    <HudChip v-if="lidClosed" class="gap-legacy-4">
      <Laptop :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('flow.lid.title') }}
    </HudChip>
    <HudChip v-if="fps !== null" class="tabular-nums">
      {{ t('hud.fps', { fps: n(fps, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }) }}
    </HudChip>
  </div>
</template>
