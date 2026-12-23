<script setup lang="ts">
// S04 Controller (Screens r01-s04, only while one is connected): the A/B layout (`pad.ab`) as two
// choice cards (the d-pad moves, A chooses), and the TesterCard: every key held lights up, the
// line under them names the last press and what it does in the game. The only step with «Salta».
import { computed } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import { ChoiceCard, ChoiceGroup } from '@/design-system/components/card'
import { TesterCard, type TesterPress } from '@/design-system/components/tester-card'
import type { PadInfo, Pos } from '@/emu'
import { gamepadName } from '@/i18n/labels'
import { AB_LAYOUTS, type AbLayout } from '@/lib/controls'
import { testerKeys } from '@/components/controls/testerKeys'

const props = defineProps<{
  pad: PadInfo
  ab: AbLayout
  held: Pos[]
  last?: TesterPress
}>()
const emit = defineEmits<{ ab: [id: AbLayout] }>()
const { t } = useI18n()

const keys = computed(() => testerKeys(props.pad.family))
const choose = (v: unknown) => emit('ab', v as AbLayout)
</script>

<template>
  <p
    data-slot="ed-page__lead"
    class="m-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-pretty text-ink-muted tv:font-book"
  >
    {{ t('firstRun.controller.lead', { name: gamepadName(pad) }) }}
  </p>
  <ChoiceGroup
    :model-value="ab"
    :aria-label="t('firstRun.controller.layouts')"
    class="grid grid-cols-2 gap-(--d-scene-list-gap) touch:grid-cols-1"
    @update:model-value="choose"
  >
    <RadioGroupItem v-for="id in AB_LAYOUTS" :key="id" :value="id" as-child>
      <ChoiceCard
        :title="t(`firstRun.controller.option.${id}`)"
        :text="t(`firstRun.controller.${id}`)"
        :data-nav-initial="id === 'nintendo' ? '' : undefined"
      />
    </RadioGroupItem>
  </ChoiceGroup>
  <!-- As wide as the scene (Screens r01-s04: the tester at width 100%). -->
  <TesterCard :keys="keys" :held="held" :last="last" class="w-full" />
</template>
