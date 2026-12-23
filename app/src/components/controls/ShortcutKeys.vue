<script setup lang="ts">
// What to press for a shortcut, as Kbds (Screens r09-c01, r09-c03): each alternative a row of keys
// pressed together with no «+» between them (Kit «Kbd»: KbdRow), the alternatives apart with a
// muted «o» between them (F2 o F3), so two ways to do it never read as keys pressed together.
import { useI18n } from '@/i18n/typed'
import type { TesterKey } from '@/design-system/components/tester-card'
import { Kbd, KbdRow } from '@/design-system/components/kbd'

defineProps<{ keys: TesterKey[][] }>()
const { t } = useI18n()
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-2">
    <template v-for="(alt, i) in keys" :key="i">
      <span
        v-if="i > 0"
        class="text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted"
        >{{ t('controls.or') }}</span
      >
      <KbdRow>
        <Kbd v-for="k in alt" :key="k.id" :shape="k.shape" :icon="k.icon" :label="k.label">{{
          k.label
        }}</Kbd>
      </KbdRow>
    </template>
  </span>
</template>
