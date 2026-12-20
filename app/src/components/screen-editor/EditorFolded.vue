<script setup lang="ts">
// The C09 editor's panel folded («Riduci», Select): no frame draws it; composed as C06's folded
// tools (frames r07-c06-… «Strumenti ridotti»): a Card row at the top with the chosen screen's name
// and width (kept from the old pill, review 20: the user still sees what the d-pad and the stick
// act on), then «Mostra le opzioni» and «Salva», so the whole window is free to drag and resize.
import { useI18n } from '@/i18n/typed'
import { Save, SlidersHorizontal } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Card, CardText, CardTitle } from '@/design-system/components/card'

defineProps<{
  /** The chosen screen's full name («Schermo inferiore»). */
  screenName: string
  /** Its width in per cent, already formatted («37,5»). */
  width: string
  busy: boolean
  canSave: boolean
}>()
const emit = defineEmits<{ expand: []; save: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card as="section" :aria-label="t('screenEditor.title')" class="flex-row items-center">
    <div class="flex min-w-0 flex-1 flex-col">
      <CardTitle as="h2">{{ screenName }}</CardTitle>
      <CardText>{{ t('screenEditor.width', { n: width }) }}</CardText>
    </div>
    <Button :icon="SlidersHorizontal" @click="emit('expand')">
      {{ t('screenEditor.expand') }}
    </Button>
    <Button
      :emphasis="ButtonEmphasis.High"
      :icon="Save"
      :busy="busy"
      :disabled="!canSave"
      @click="emit('save')"
    >
      {{ t('screenEditor.save') }}
    </Button>
  </Card>
</template>
