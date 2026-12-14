<script setup lang="ts">
// «… è già usato per … Scambiali?» under the row that asked (C02, C03): swap the two, or cancel.
// It takes the focus as it appears, on «Scambia», so A answers it at once.
import { onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArrowLeftRight, Undo2 } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'

defineProps<{ text: string }>()
const emit = defineEmits<{ swap: []; cancel: [] }>()
const { t } = useI18n()

const swapButton = ref<{ $el: HTMLElement } | null>(null)
onMounted(() => swapButton.value?.$el.focus())
</script>

<template>
  <div
    class="flex items-center gap-legacy-8 border-t border-legacy-warning-edge bg-legacy-warning-tint px-legacy-12 py-legacy-6 [break-before:avoid-column]"
    role="alert"
  >
    <span class="flex-1">{{ text }}</span>
    <Button ref="swapButton" :icon="ArrowLeftRight" @click="emit('swap')">
      {{ t('controls.swap') }}
    </Button>
    <Button :icon="Undo2" @click="emit('cancel')">{{ t('controls.cancel') }}</Button>
  </div>
</template>
