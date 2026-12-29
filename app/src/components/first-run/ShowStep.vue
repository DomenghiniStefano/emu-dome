<script setup lang="ts">
// The presentation's words (S01, frames a01-104 … a01-114): the welcome («Ecco EmuDome», that no
// game is included, the consoles), «I tuoi giochi», «Salvataggi», «In gioco» (how to play, by
// device: the touch controls on the phone, the keyboard on a computer).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import OnbHead from './OnbHead.vue'
import { Step, type ShowStep } from './steps'

const props = defineProps<{ step: ShowStep; titleId: string; touch: boolean }>()
const { t } = useI18n()

const lead = computed(() => {
  if (props.step !== Step.Play) return t(`firstRun.${props.step}.lead`)
  return t(props.touch ? 'firstRun.play.leadTouch' : 'firstRun.play.leadKeyboard')
})
</script>

<template>
  <OnbHead :title-id="titleId" :title="t(`firstRun.${props.step}.title`)">{{ lead }}</OnbHead>
  <p v-if="step === Step.Welcome" class="ed-onb-note">{{ t('firstRun.welcome.consoles') }}</p>
</template>
