<script setup lang="ts">
// «Velocità» on the first level (frames r06-g07-menu-rapido-d / -t, the phone's «Velocità» level):
// Normale, Veloce and Lento with the factor each setting gives, as a Segmented across the panel.
// A speed set elsewhere (Massima from a shortcut) chooses none. The keys go in tooltips, not here
// (Kit QuickMenu «Il tasto dentro Carica e Salva»).
import { computed } from 'vue'
import type { SettingKey, SettingValue, Speed } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { msg } from '@/lib/settingsModel'
import { QuickMenuHint } from '@/design-system/components/quick-menu'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { SPEED_CHOICE_LABEL, SpeedChoiceId, chosenSpeed, type SpeedChoice } from './speedChoices'

const props = defineProps<{
  choices: SpeedChoice[]
  /** The speed the game runs at now. */
  speed: Speed
  /** The options of `speed.ffval` and `speed.slow`, for the factor under each mode. */
  ffOption: SettingValue | null
  slowOption: SettingValue | null
}>()
const emit = defineEmits<{ speed: [Speed] }>()

const { t } = useI18n()

/** A mode's factor as its setting names it («4×»), '' while unknown. */
const optionText = (key: SettingKey, id: SettingValue | null) =>
  typeof id === 'string' ? t(msg.option(key, id)) : ''
function factor(id: SpeedChoiceId): string {
  switch (id) {
    case SpeedChoiceId.Normal:
      return t('speed.factor', { value: 1 })
    case SpeedChoiceId.FastForward:
      return optionText('speed.ffval', props.ffOption)
    case SpeedChoiceId.SlowMotion:
      return optionText('speed.slow', props.slowOption)
  }
}

const model = computed({
  get: () => chosenSpeed(props.choices, props.speed),
  set: id => {
    const choice = props.choices.find(c => c.id === id)
    if (choice) emit('speed', choice.speed)
  },
})
</script>

<template>
  <Segmented v-model="model" :label="t('qm.speedPage')" block>
    <SegmentedItem v-for="c in choices" :key="c.id" :value="c.id"
      >{{ t(SPEED_CHOICE_LABEL[c.id])
      }}<QuickMenuHint>{{ factor(c.id) }}</QuickMenuHint></SegmentedItem
    >
  </Segmented>
</template>
