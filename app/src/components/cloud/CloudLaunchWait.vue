<script setup lang="ts">
// The starting scene waiting for another device (#195): its saves going up («{device} sta
// caricando i salvataggi. Il gioco parte appena arrivano.», with how far they are), or, after
// G05's «Aspetta», the game still open there. cloudState.ts checks again every few seconds and
// opens the game once they arrived. «Gioca senza aspettare» opens it now with this device's saves;
// «Annulla» (or B) opens nothing. Mounted only while it waits (GameFlowOverlays), with a nav scope
// of its own so A presses the first button.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SkipForward } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { sizeLabel } from '@/i18n/labels'
import { useNavScope } from '@/nav'
import { answerWait, type LaunchWait } from './cloudState'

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
    : null,
)
</script>

<template>
  <div ref="root" class="flex flex-col items-center gap-legacy-8">
    <p class="m-legacy-0 text-center text-legacy-ink-muted">{{ text }}</p>
    <p v-if="amount" class="m-legacy-0 text-center text-legacy-caption text-legacy-ink-muted">
      {{ amount }}
    </p>
    <div class="flex flex-wrap justify-center gap-legacy-8">
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Medium"
        @click="answerWait('cancel')"
      >
        {{ t('cloud.launchWait.cancel') }}
      </Button>
      <Button
        :size="ButtonSize.Medium"
        :icon="SkipForward"
        data-nav-initial
        @click="answerWait('skip')"
      >
        {{ t('cloud.pull.skip') }}
      </Button>
    </div>
  </div>
</template>
