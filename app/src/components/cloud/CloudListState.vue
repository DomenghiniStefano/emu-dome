<script setup lang="ts">
// A Cloud tab's list read from Google Drive (Trello #31): until its first answer a card that says
// it is reading, with a bar; a first read that failed says why and offers «Riprova»; once read,
// the rows (the slot), and while they are read again a thin band on the list's top edge, the rows
// kept as they are (never blanked). A functional placeholder until it is designed.
import { useI18n } from 'vue-i18n'
import { RefreshCw } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import { EmptyState, EmptyStateVariant } from '@/design-system/components/empty-state'
import { Progress } from '@/design-system/components/progress'
import { errorText } from '@/i18n/labels'

defineProps<{
  /** The first answer arrived. */
  loaded: boolean
  /** A read is running (the first, or again over the rows). */
  loading: boolean
  /** The first read failed (null: it did not). */
  error: unknown
  /** What is read, for the bar's accessible name (already translated). */
  label: string
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="loaded" class="relative flex flex-col" :aria-busy="loading ? 'true' : undefined">
    <slot />
    <Progress v-if="loading" class="absolute inset-x-12 top-0" :label="label" />
  </div>
  <EmptyState
    v-else-if="error !== null && !loading"
    as="div"
    :variant="EmptyStateVariant.Card"
    :text="errorText(error)"
  >
    <Button :icon="RefreshCw" @click="emit('retry')">
      {{ t('cloud.list.retry') }}
    </Button>
  </EmptyState>
  <EmptyState
    v-else
    as="div"
    role="status"
    :variant="EmptyStateVariant.Card"
    :text="t('cloud.list.loading')"
  >
    <Progress class="w-progress max-w-full" :label="label" />
  </EmptyState>
</template>
