<script setup lang="ts">
// One setting a game has a value of its own for (the details' «Impostazioni» tab): its name, the
// game's value, «Senza: {value} ({source})» (what the game gets without it, and from where) and
// «Ripristina». Phone in portrait: the game's value under the name, «Senza: …» under it.
import { useI18n } from '@/i18n/typed'
import { Undo2 } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import type { OverrideRow } from './gameOverrides'

defineProps<{ row: OverrideRow; phone: boolean }>()
const emit = defineEmits<{ reset: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex items-center gap-legacy-10 px-legacy-12 py-legacy-8 touch:px-legacy-14">
    <span
      v-if="!phone"
      class="size-legacy-6 flex-none rounded-full bg-legacy-accent-text"
      aria-hidden="true"
    />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
      <span class="font-legacy-medium">{{ row.name }}</span>
      <span v-if="phone" class="text-legacy-body text-legacy-accent-text">{{ row.value }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted">{{ row.without }}</span>
    </div>
    <span v-if="!phone" class="font-legacy-semibold text-legacy-accent-text">{{ row.value }}</span>
    <!-- Repeated on every row: the icon alone (#104), the touch minimum on the phone. -->
    <Button
      :variant="ButtonVariant.GhostRegular"
      :size="ButtonSize.IconRow"
      :icon="Undo2"
      :label="t('settingsUi.reset')"
      class="flex-none"
      @click="emit('reset')"
    />
  </div>
</template>
