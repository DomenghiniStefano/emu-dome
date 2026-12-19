<script setup lang="ts">
// The starting scene waiting for another device (#195; no frame: composed like G03, frame
// r04-g01-scena-di-avvio-p): its saves going up («{device} sta caricando i salvataggi. Il gioco
// parte appena arrivano.», with how far they are), or, after G05's «Aspetta», the game still open
// there. cloudState.ts checks again every few seconds and opens the game once they arrived. «Gioca
// senza aspettare» (Medium, as G03's) opens it now with this device's saves; «Annulla» (Low, or B)
// opens nothing. Mounted only while it waits (GameFlowOverlays), with a nav scope of its own so A
// presses «Gioca senza aspettare».
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SkipForward } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Progress } from '@/design-system/components/progress'
import { SCENE_ACTIONS, SCENE_BAR, SCENE_COLUMN } from '@/components/game/scene'
import { sizeLabel } from '@/i18n/labels'
import { useNavScope } from '@/nav'
import { answerWait, type LaunchWait } from './cloudState'
import { waitShare } from './launchWait'

const props = defineProps<{ wait: LaunchWait }>()
const { t } = useI18n()

const root = ref<HTMLElement | null>(null)
useNavScope(root, { autofocus: true, back: () => answerWait('cancel') })

const text = computed(() =>
  props.wait.reason === 'closing'
    ? t('cloud.launchWait.closing', { device: props.wait.device })
    : t('cloud.launchWait.open', { device: props.wait.device }),
)
const amount = computed(() =>
  props.wait.reason === 'closing' && props.wait.total > 0
    ? t('cloud.launchWait.amount', {
        done: sizeLabel(props.wait.done),
        total: sizeLabel(props.wait.total),
      })
    : undefined,
)
const share = computed(() => waitShare(props.wait.done, props.wait.total))
</script>

<template>
  <div ref="root" :class="SCENE_COLUMN">
    <Progress :label="text" :value="share" :detail="amount" :class="SCENE_BAR" />
    <div :class="SCENE_ACTIONS">
      <Button :emphasis="ButtonEmphasis.Low" @click="answerWait('cancel')">{{
        t('cloud.launchWait.cancel')
      }}</Button>
      <Button
        :emphasis="ButtonEmphasis.Medium"
        :icon="SkipForward"
        data-nav-initial
        @click="answerWait('skip')"
        >{{ t('cloud.pull.skip') }}</Button
      >
    </div>
  </div>
</template>
