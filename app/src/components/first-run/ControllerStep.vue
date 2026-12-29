<script setup lang="ts">
// Step 2 (S04, a01-130 … a01-135): the controller.
// - none connected: how to connect one, and that the game plays without (the touch controls on the
//   phone, the keyboard on a computer); the scene waits for it;
// - connected: «Come vuoi A e B?» (`pad.ab`), two choice cards (the d-pad moves, A chooses; «A in
//   basso» swaps A and B on the scene's controller, `js-basso`), and the button test: every key
//   held lights up, the line under them names the last press and what it does in the game. While
//   the test's card has the focus every button is the test's: «Premi Home per uscire».
import { computed } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import { ChoiceCard, ChoiceGroup } from '@/design-system/components/card'
import { FieldNote } from '@/design-system/components/field'
import { TesterCard, type TesterPress } from '@/design-system/components/tester-card'
import type { PadInfo, Pos } from '@/emu'
import { gamepadName } from '@/i18n/labels'
import { AB_LAYOUTS, type AbLayout } from '@/lib/controls'
import { testerKeys } from '@/components/controls/testerKeys'
import OnbHead from './OnbHead.vue'

const props = defineProps<{
  titleId: string
  touch: boolean
  pad: PadInfo | null
  ab: AbLayout
  held: Pos[]
  last?: TesterPress
  /** The test is on: the controller's buttons go to it. */
  testing: boolean
}>()
const emit = defineEmits<{ ab: [id: AbLayout]; testStart: []; testStop: [] }>()
const { t } = useI18n()

const keys = computed(() => (props.pad ? testerKeys(props.pad.family) : []))
const choose = (v: unknown) => emit('ab', v as AbLayout)
</script>

<template>
  <OnbHead
    :title-id="titleId"
    :title="t(pad ? 'firstRun.controller.title' : 'firstRun.controller.waitTitle')"
    :console="t('firstRun.stepOf', { n: 2, total: 3 })"
  >
    {{
      pad
        ? t('firstRun.controller.lead', { name: gamepadName(pad) })
        : t('firstRun.controller.waitLead')
    }}
  </OnbHead>
  <FieldNote v-if="!pad" class="cs-aiuto">
    {{ t(touch ? 'firstRun.controller.waitTouch' : 'firstRun.controller.waitKeyboard') }}
  </FieldNote>
  <template v-else>
    <ChoiceGroup
      :model-value="ab"
      :aria-label="t('firstRun.controller.layouts')"
      class="cs-carte"
      @update:model-value="choose"
    >
      <RadioGroupItem v-for="id in AB_LAYOUTS" :key="id" :value="id" as-child>
        <ChoiceCard
          :title="t(`firstRun.controller.option.${id}`)"
          :text="t(`firstRun.controller.${id}`)"
          :class="id === 'printed' && 'js-basso'"
          :data-nav-initial="id === ab ? '' : undefined"
        />
      </RadioGroupItem>
    </ChoiceGroup>
    <TesterCard
      :keys
      :held
      :last
      :exit-key="testing ? t('flow.hintHome') : undefined"
      :exit-words="t('firstRun.controller.testExit', { key: '{key}' })"
      class="cs-tester"
      @enter="emit('testStart')"
      @leave="emit('testStop')"
    />
  </template>
</template>
