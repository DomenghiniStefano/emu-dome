<script setup lang="ts">
// «Preset» in «Schermi e immagine» (frame a06-019, Kit «Card» choice cards): image size, smoothing
// and the screen effect in one press, each card with its description. The pick whose values are
// all in force has the check; none has it after a change of one setting. The d-pad moves the focus,
// A chooses (ChoiceGroup). A pick that would change a setting locked here is unavailable and says
// why (the effects on the Compatible method).
import { computed } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import {
  ChoiceCard,
  ChoiceCardLayout,
  ChoiceGroup,
  ChoiceRows,
} from '@/design-system/components/card'
import { QM_BLOCK_TITLE } from '@/design-system/components/quick-menu'
import type { ScreenPick, ScreenPickId } from './screenPicks'

const props = defineProps<{
  picks: ScreenPick[]
  /** In a block titled by its page (Settings › Schermi e immagine): no title of its own. */
  noTitle?: boolean
}>()
const emit = defineEmits<{ pick: [ScreenPickId] }>()

const { t } = useI18n()
const chosen = computed(() => props.picks.find(p => p.on)?.id)
</script>

<template>
  <div>
    <!-- The group is named by the same words for a reader. -->
    <h3 v-if="!noTitle" :class="QM_BLOCK_TITLE" aria-hidden="true">{{ t('qm.picks.label') }}</h3>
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
          <ChoiceCard
            :layout="ChoiceCardLayout.Row"
            :title="t(p.label)"
            :text="t(p.text)"
            :why="p.why ? t(p.why) : undefined"
          />
        </RadioGroupItem>
      </ChoiceRows>
    </ChoiceGroup>
  </div>
</template>
