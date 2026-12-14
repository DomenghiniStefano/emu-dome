<script setup lang="ts">
// A scan in progress (S03's bar, indeterminate: the total is not known up front), with the games
// found so far.
import { useI18n } from '@/i18n/typed'
import { Progress } from '@/design-system-legacy/components/progress'
import LibraryBanner from './LibraryBanner.vue'

defineProps<{ progress: { found: number } | null }>()

const { t } = useI18n()
</script>

<template>
  <LibraryBanner>
    <span class="font-legacy-medium whitespace-nowrap">{{ t('library.scan.title') }}</span>
    <Progress class="max-w-legacy-scan min-w-legacy-0 flex-1" :label="t('library.scan.title')" />
    <span v-if="progress" class="text-legacy-ink-muted tabular-nums">
      {{ t('library.scan.found', { found: progress.found }, progress.found) }}
    </span>
  </LibraryBanner>
</template>
