<script setup lang="ts">
// The startup splash, at every start (DS.md §4 «Onboarding», `ed-splash`): Domì wakes up over the
// app while it loads, then fades out on the first run or the library. It takes over from
// index.html's copy of its first frame (lib/splash.ts), at the same place and size: its form comes
// from the same media queries, not from the device layout, which the settings give later. It
// leaves once Domì is awake and the app `ready`, or at once when a game starts (`cut`: the game
// given at startup or the last one shows its own scene); once gone it does not come back, and
// Android's system bars take the theme's ground (`splashGone`, lib/theme.ts).
import { ref, watchEffect } from 'vue'
import { Splash, SplashForm } from '@/design-system/components/onboarding'
import { splashGone } from '@/lib/theme'

const props = defineProps<{ ready: boolean; cut: boolean }>()

const coarse = window.matchMedia('(pointer: coarse)').matches
const upright = window.matchMedia('(orientation: portrait)').matches
const form = coarse ? (upright ? SplashForm.Phone : SplashForm.Landscape) : SplashForm.Desktop

const awake = ref(false)
const gone = ref(false)
watchEffect(() => {
  if ((awake.value && props.ready) || props.cut) gone.value = true
})
</script>

<template>
  <Transition
    leave-active-class="transition-opacity duration-panel ease-out"
    leave-to-class="opacity-0"
    @after-leave="splashGone"
  >
    <div v-if="!gone" class="fixed inset-0 z-tooltip">
      <Splash :form @done="awake = true" />
    </div>
  </Transition>
</template>
