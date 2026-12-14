<script setup lang="ts">
// The Drive space of «Gestisci», as last measured: a thin bar (EmuDome's share in the accent, the
// rest of the account's used space neutral, over the free part), under it «EmuDome 164 MB» with
// its swatch and «4,3 GB liberi di 15 GB». With no limit, or before Drive measured it, one line
// of words and no bar. The words say it all: the bar is hidden from assistive technology.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { CloudStatus } from '@/emu'
import { sizeLabel } from '@/i18n/labels'
import { shareWidth, spaceBar } from './cloud'

const props = defineProps<{ status: CloudStatus }>()
const { t } = useI18n()

const bar = computed(() => spaceBar(props.status))
/** The limited space's words and the bar's widths; null with no limit or no measure. */
const limited = computed(() => {
  const b = bar.value
  if (!b || b.limit === null || b.free === null) return null
  return {
    emudome: shareWidth(b.emudome),
    other: shareWidth(b.other),
    emudomeText: t('cloud.space.emudome', { size: sizeLabel(b.emudomeBytes) }),
    freeText: t('cloud.space.free', { free: sizeLabel(b.free), total: sizeLabel(b.limit) }),
  }
})
const line = computed(() =>
  bar.value
    ? t('cloud.space.compactUnlimited', { emudome: sizeLabel(bar.value.emudomeBytes) })
    : t('cloud.space.unknown'),
)
</script>

<template>
  <div v-if="limited" class="flex flex-col gap-legacy-4">
    <div
      class="flex h-legacy-4 overflow-hidden rounded-legacy-badge bg-legacy-surface-raised"
      aria-hidden="true"
    >
      <span class="block h-full bg-legacy-accent" :style="{ width: limited.emudome }" />
      <span class="block h-full bg-legacy-ink-faint" :style="{ width: limited.other }" />
    </div>
    <div
      class="flex items-center justify-between gap-legacy-8 text-legacy-caption text-legacy-ink-muted tabular-nums"
    >
      <span class="flex min-w-legacy-0 items-center gap-legacy-4">
        <span
          class="size-legacy-8 flex-none rounded-legacy-badge bg-legacy-accent"
          aria-hidden="true"
        />
        <span class="truncate">{{ limited.emudomeText }}</span>
      </span>
      <span class="truncate">{{ limited.freeText }}</span>
    </div>
  </div>
  <span v-else class="text-legacy-caption text-legacy-ink-muted tabular-nums">{{ line }}</span>
</template>
