<script setup lang="ts">
// The C09 editor's panel folded («Riduci», Select): no frame draws it; composed as C06's folded
// tools (frames r07-c06-… «Strumenti ridotti»): a Card row at the top with «Mostra le opzioni» and
// «Salva», so the whole window is free to drag and resize.
import { useI18n } from '@/i18n/typed'
import { Save, SlidersHorizontal } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'

defineProps<{ busy: boolean; canSave: boolean }>()
const emit = defineEmits<{ expand: []; save: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card as="section" :aria-label="t('screenEditor.title')" class="flex-row justify-end">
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
