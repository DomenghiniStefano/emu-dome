<script setup lang="ts">
// G11: the confirmation of «Riavvia il gioco», in place of the menu. «Annulla», the quiet way out,
// stays words (#104), so the confirmation is the one with an icon.
import { useI18n } from '@/i18n/typed'
import { RefreshCw } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { FocusMark } from './view'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

/** The restart is running (the core starts over): its button turns. */
defineProps<{ restarting?: boolean }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()

const { t } = useI18n()
const initial = { [FocusMark.SubInitial]: '' }
</script>

<template>
  <Heading as="h2" :variant="HeadingVariant.PageTitle">{{ t('qm.restartTitle') }}</Heading>
  <p class="m-legacy-0 text-legacy-ink-muted">{{ t('qm.restartText') }}</p>
  <div class="flex justify-end gap-legacy-8 pt-legacy-4">
    <Button
      v-bind="initial"
      :variant="ButtonVariant.Soft"
      :size="ButtonSize.Menu"
      class="min-w-legacy-0"
      @click="emit('cancel')"
    >
      {{ t('qm.cancel') }}
    </Button>
    <Button
      :variant="ButtonVariant.DangerOutline"
      :size="ButtonSize.Menu"
      class="min-w-legacy-0"
      :icon="RefreshCw"
      :loading="restarting"
      @click="emit('confirm')"
    >
      {{ t('qm.restartConfirm') }}
    </Button>
  </div>
</template>
