<script setup lang="ts">
// The changes «in prova» (G16, G10 and the phone's G09): what they are, that closing the game
// drops them, and the three answers (undo, save for this game, save for the whole console).
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import TrialActions from './TrialActions.vue'

defineProps<{
  title: string
  consoleName: string
}>()
const emit = defineEmits<{ discard: []; commit: ['game' | 'console'] }>()

const { t } = useI18n()
</script>

<template>
  <div
    class="flex flex-col gap-legacy-8 rounded-legacy-card border border-legacy-accent-text bg-legacy-surface p-legacy-card-pad"
    role="status"
  >
    <div>
      <div class="font-legacy-semibold">{{ title }}</div>
      <div class="text-legacy-caption text-legacy-ink-muted">{{ t('qm.trialHint') }}</div>
    </div>
    <div class="grid grid-cols-[1fr_1fr] gap-legacy-8">
      <TrialActions @discard="emit('discard')" @commit-game="emit('commit', 'game')" />
    </div>
    <Button
      :variant="ButtonVariant.Link"
      :size="ButtonSize.Text"
      class="self-start underline"
      @click="emit('commit', 'console')"
    >
      {{ t('qm.saveConsole', { console: consoleName }) }}
    </Button>
  </div>
</template>
