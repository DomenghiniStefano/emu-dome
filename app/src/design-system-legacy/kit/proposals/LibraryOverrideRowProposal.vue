<script setup lang="ts">
// Kit proposal (library group, «Override row»): the game's value in the ink colour, semibold, with
// the accent kept only on the «changed» dot (accent only on the main action). Desktop layout only.
// Only shown on the Kit page.
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import type { OverrideRow } from '@/components/details/gameOverrides'

defineProps<{ row: OverrideRow }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex items-center gap-legacy-10 px-legacy-12 py-legacy-8">
    <span class="size-legacy-6 flex-none rounded-full bg-legacy-accent-text" aria-hidden="true" />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
      <span class="font-legacy-medium">{{ row.name }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted">{{ row.without }}</span>
    </div>
    <span class="font-legacy-semibold text-legacy-ink">{{ row.value }}</span>
    <Button :variant="ButtonVariant.GhostRegular" :size="ButtonSize.Small" class="flex-none">
      {{ t('settingsUi.reset') }}
    </Button>
  </div>
</template>
