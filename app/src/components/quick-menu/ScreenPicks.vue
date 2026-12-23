<script setup lang="ts">
// G09 quick picks over the settings (Kit «Card» choice rows, frames r06-g09-schermi-e-immagine-*):
// image size, smoothing and the screen effect in one press, «in prova». The pick whose values are
// all in force has the check; none has it after a change of one setting. The d-pad moves the focus,
// A chooses (ChoiceGroup). A pick that would change a setting locked here is unavailable; the
// setting's tile says why.
import { computed } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import {
  ChoiceCard,
  ChoiceCardLayout,
  ChoiceGroup,
  ChoiceRows,
} from '@/design-system/components/card'
import type { ScreenPick, ScreenPickId } from './screenPicks'

const props = defineProps<{ picks: ScreenPick[] }>()
const emit = defineEmits<{ pick: [ScreenPickId] }>()

const { t } = useI18n()
const chosen = computed(() => props.picks.find(p => p.on)?.id)
</script>

<template>
  <ChoiceGroup
    :model-value="chosen"
    :aria-label="t('qm.picks.label')"
    as-child
    @update:model-value="id => emit('pick', id as ScreenPickId)"
  >
    <ChoiceRows>
      <RadioGroupItem
        v-for="p in picks"
        :key="p.id"
        :value="p.id"
        :disabled="!p.available"
        as-child
      >
        <ChoiceCard :layout="ChoiceCardLayout.Row" :title="t(p.label)" />
      </RadioGroupItem>
    </ChoiceRows>
  </ChoiceGroup>
</template>
