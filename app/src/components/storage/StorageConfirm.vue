<script setup lang="ts">
// Every deletion of «Gestisci lo spazio» asks first (the owner's card), whatever
// `general.confirmdel` says: what goes and what stays («I salvataggi restano»). The safe way out
// takes the focus; the deletion is the danger action.
import type { Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogTone } from '@/design-system-legacy/components/dialog'
import FlowDialog from '@/components/game/FlowDialog.vue'

// `busy`: the deletion runs while the dialog stays open; its confirm button turns (Button
// `loading`) and the page ignores the way out meanwhile.
defineProps<{ title: string; text: string; confirm: string; icon: Component; busy?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const { t } = useI18n()
</script>

<template>
  <FlowDialog :title="title" :tone="DialogTone.Danger" escape-closes @back="emit('cancel')">
    <p class="m-legacy-0">{{ text }}</p>
    <template #actions>
      <Button :size="ButtonSize.Medium" data-nav-initial @click="emit('cancel')">
        {{ t('storage.page.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.Danger"
        :size="ButtonSize.Medium"
        :icon="icon"
        :loading="busy"
        @click="emit('confirm')"
      >
        {{ confirm }}
      </Button>
    </template>
  </FlowDialog>
</template>
