<script setup lang="ts">
// The head of C02–C04: «‹ Controlli» back to C01, above the device's name and state.
import { useI18n } from '@/i18n/typed'
import { ChevronLeft } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

defineProps<{ name: string; detail: string }>()
const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col">
    <Button
      :variant="ButtonVariant.Ghost"
      :size="ButtonSize.TextLine"
      class="mb-legacy-4 -ml-legacy-6 self-start"
      :icon="ChevronLeft"
      data-nav-initial
      @click="emit('back')"
    >
      {{ t('shell.controls') }}
    </Button>
    <Heading as="h2" :variant="HeadingVariant.Title">{{ name }}</Heading>
    <div class="text-legacy-ink-muted">{{ detail }}</div>
  </div>
</template>
