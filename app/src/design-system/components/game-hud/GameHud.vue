<script setup lang="ts">
// What EmuDome writes over the game while it runs (Kit «GameHud», `ed-hud`): no parts of its own,
// Badges over the cover (`BadgeTone.Cover`) and a Snackbar. The layer covers the window; the
// indicators go over the game's rectangle (`game`), the hint at the window's top centre; the speed
// can be put apart from them, outside that rectangle (`speedAt`).
//
// - `speed` («4×», lib/formats.ts `speedText`), `paused`, `fps` («59,7 FPS»): each only when it
//   says something (a speed other than 1×, the game paused, «Mostra i fotogrammi al secondo» on).
//   Speed and pause are in a `role="status"` region, announced when they change; the frames per
//   second stay out of it (`aria-hidden`), they change several times a second.
// - `hint`: the keys that open the quick menu (desktop Esc and Home, TV the controller's Home),
//   shown while set: «Esc o Home per il menu rapido», a Snackbar on the game (`aria-live="polite"`).
//   The game screen shows it when the game starts and takes it away after 4 s; on the phone only
//   with a keyboard or a controller (the touch controls' menu key is on the screen).
// - the default slot: more indicators the screen announces with speed and pause (Badges
//   `BadgeTone.Cover`: «Riavvolgimento», «41 FPS su 60» while the game is not at full speed).
import { computed } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Kbd } from '@/design-system/components/kbd'
import { Snackbar, SnackbarHostForm } from '@/design-system/components/snackbar'
import {
  SNACKBAR_ENTER,
  SNACKBAR_LEAVE,
  snackbarFromVariants,
} from '@/design-system/components/snackbar/variants'
import { textParts } from '@/design-system/components/tester-card/testerCard'
import {
  HUD,
  HUD_GAME,
  HUD_HINT,
  HUD_KEYS,
  HUD_ROW,
  HUD_SPEED,
  HUD_SPEED_UNSEEN,
  HUD_STATUS,
} from './variants'

defineProps<{
  speed?: string
  paused?: boolean
  fps?: string
  hint?: string[]
  /** The game's rectangle in the layer (CSS lengths: left, top, width, height), where the
   * indicators go; the hint stays at the layer's top. Not given: the whole layer. */
  game?: { left: string; top: string; width: string; height: string }
  /** The speed apart from the other indicators: the style of the box it sits in (place and flex
   * alignment), or null when there is no room for it (only announced). Not given: in the row. */
  speedAt?: Record<string, string> | null
}>()

const texts = useDsTexts()
const hintParts = computed(() => textParts(texts.value.hudHint))
const hintFrom = snackbarFromVariants({ form: SnackbarHostForm.Game })
</script>

<template>
  <div data-slot="ed-hud-layer" :class="HUD">
    <!-- Always there, empty when there is nothing to say: a status region mounted with its first
         words is not announced, so the first pause would be silent. -->
    <span
      v-if="speedAt !== undefined"
      data-slot="ed-hud-speed"
      role="status"
      :class="speedAt ? HUD_SPEED : HUD_SPEED_UNSEEN"
      :style="speedAt ?? undefined"
    >
      <Badge v-if="speed" :tone="BadgeTone.Cover">{{ speed }}</Badge>
    </span>
    <div :class="HUD_GAME" :style="game">
      <div data-slot="ed-hud" :class="HUD_ROW">
        <span role="status" :class="HUD_STATUS">
          <Badge v-if="speed && speedAt === undefined" :tone="BadgeTone.Cover">{{ speed }}</Badge>
          <Badge v-if="paused" :tone="BadgeTone.Cover">{{ texts.hudPaused }}</Badge>
          <slot />
        </span>
        <Badge v-if="fps" :tone="BadgeTone.Cover" aria-hidden="true">{{ fps }}</Badge>
      </div>
    </div>
    <div aria-live="polite" :class="HUD_HINT">
      <!-- It comes and goes as the Kit's Snackbar on the game does (SnackbarHost's transition). -->
      <Transition
        :enter-active-class="SNACKBAR_ENTER"
        :leave-active-class="SNACKBAR_LEAVE"
        :enter-from-class="hintFrom"
        :leave-to-class="hintFrom"
      >
        <Snackbar v-if="hint?.length" :form="SnackbarHostForm.Game">
          <template v-for="(part, i) in hintParts" :key="i">
            <span v-if="'place' in part" :class="HUD_KEYS">
              <template v-for="(key, k) in hint" :key="key">
                <!-- The spaces are for the screen reader; the row's gap draws them. -->
                <template v-if="k > 0">{{ ` ${texts.hudOr} ` }}</template>
                <Kbd>{{ key }}</Kbd>
              </template>
            </span>
            <template v-else>{{ part.text }}</template>
          </template>
        </Snackbar>
      </Transition>
    </div>
  </div>
</template>
