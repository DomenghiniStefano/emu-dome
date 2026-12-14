<script setup lang="ts">
// Where the first run is: one dot per step, the current one long, the ones done half accent.
// On the phone they sit lower, above the step. Sizes 72 and 88 are the boards' own.
import { useI18n } from '@/i18n/typed'
import type { FirstRunStep } from '@/emu'

defineProps<{ steps: FirstRunStep[]; index: number; known: boolean }>()
const { t } = useI18n()

const dotClass = (i: number, index: number) =>
  i === index
    ? 'w-legacy-24 bg-legacy-accent-text'
    : i < index
      ? 'w-legacy-8 bg-legacy-dot-done'
      : 'w-legacy-8 bg-legacy-dot'
</script>

<template>
  <ol
    class="m-legacy-0 flex h-legacy-dots flex-none list-none items-center justify-center gap-legacy-8 p-legacy-0 touch:h-legacy-dots-touch touch:items-end touch:pb-legacy-12"
    :class="!known && 'invisible'"
    :aria-label="t('firstRun.steps')"
  >
    <li
      v-for="(s, i) in steps"
      :key="s"
      class="h-legacy-8 rounded-full"
      :class="dotClass(i, index)"
      :aria-label="t(`firstRun.step.${s}`)"
      :aria-current="i === index ? 'step' : undefined"
    ></li>
  </ol>
</template>
