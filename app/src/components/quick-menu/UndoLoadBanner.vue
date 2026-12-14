<script setup lang="ts">
// G17 with a controller: after a load, «Annulla il caricamento» sits at the top of the menu until
// the next save or load.
import { useI18n } from '@/i18n/typed'
import { RotateCcw } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardPad } from '@/design-system-legacy/components/card'

defineProps<{
  /** What was loaded («Caricato dallo slot 2»). */
  text: string
  /** The «Annulla» is running: its button turns. */
  undoing?: boolean
}>()
defineEmits<{ undo: [] }>()

const { t } = useI18n()
</script>

<template>
  <Card
    :pad="CardPad.Tight"
    class="flex-row items-center gap-legacy-8 font-legacy-semibold"
    role="status"
  >
    <span class="min-w-legacy-0 flex-1">{{ text }}</span>
    <Button
      :variant="ButtonVariant.Soft"
      :size="ButtonSize.MenuCompact"
      class="min-w-legacy-0"
      :icon="RotateCcw"
      :loading="undoing"
      @click="$emit('undo')"
    >
      {{ t('qm.undoLoad') }}
    </Button>
  </Card>
</template>
