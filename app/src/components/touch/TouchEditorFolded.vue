<script setup lang="ts">
// The C06 editor's tools folded («Riduci», Select; frames r07-c06-… «Strumenti ridotti»): a Card
// row at the top with the picked element's name (kept from the old pill, review 20; the frame
// draws none), then «Mostra strumenti» and «Salva» at its end, so the rest of the screen is free
// to drag and pinch.
import { useI18n } from '@/i18n/typed'
import { Save, SlidersHorizontal } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Card, CardTitle } from '@/design-system/components/card'

defineProps<{
  /** The picked control's or screen's name, or «Tocca un comando». */
  name: string
  busy: boolean
  canSave: boolean
}>()
const emit = defineEmits<{ expand: []; save: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card as="section" :aria-label="t('touch.editor.tools')" class="flex-row items-center">
    <CardTitle as="h2" class="min-w-0 flex-1">{{ name }}</CardTitle>
    <Button :icon="SlidersHorizontal" @click="emit('expand')">
      {{ t('touch.editor.expand') }}
    </Button>
    <Button
      :emphasis="ButtonEmphasis.High"
      :icon="Save"
      :busy="busy"
      :disabled="!canSave"
      @click="emit('save')"
    >
      {{ t('touch.editor.save') }}
    </Button>
  </Card>
</template>
