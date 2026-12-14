<script setup lang="ts">
// One G09 card: the setting's name, ‹ value ›, and where the value comes from. A change «in
// prova» is marked with the accent.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import type { ScreenCard } from './screenCards'
import { useSay } from '@/i18n/message'
import { FocusMark } from './view'

const props = defineProps<{
  card: ScreenCard
  /** The page's first control: its ‹ takes the focus when the page opens. */
  first?: boolean
}>()

const { t } = useI18n()
const say = useSay()
const name = computed(() => say(props.card.name))
const sub = computed(() => {
  const s = props.card.sub
  return s.level ? t(s.key, { level: say(s.level) }) : t(s.key)
})
const firstMark = computed(() => (props.first ? { [FocusMark.SubInitial]: '' } : {}))
</script>

<template>
  <div
    class="flex min-w-legacy-0 flex-col gap-legacy-4 rounded-legacy-card border px-legacy-8 py-legacy-6 touch:justify-between"
    :class="
      card.trial
        ? 'border-legacy-accent-text bg-legacy-violet-tint'
        : 'border-legacy-line bg-legacy-surface'
    "
  >
    <span class="truncate text-legacy-caption-inline text-legacy-ink-muted">{{ name }}</span>
    <div class="flex items-center gap-legacy-4">
      <Button
        v-bind="firstMark"
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Step"
        :disabled="!card.prev"
        :icon="ChevronLeft"
        :label="t('qm.prev', { name })"
        @click="card.prev?.()"
      />
      <!-- On the phone a long value wraps, two lines at most (#167). -->
      <span
        class="min-w-legacy-0 flex-1 truncate text-center font-legacy-semibold touch:line-clamp-2 touch:whitespace-normal"
      >
        {{ card.value ? say(card.value) : '' }}
      </span>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Step"
        :disabled="!card.next"
        :icon="ChevronRight"
        :label="t('qm.next', { name })"
        @click="card.next?.()"
      />
    </div>
    <span class="line-clamp-2 text-legacy-overline-inline text-legacy-ink-muted">{{ sub }}</span>
  </div>
</template>
