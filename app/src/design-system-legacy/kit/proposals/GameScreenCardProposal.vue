<script setup lang="ts">
// Kit proposal (not applied): quick-menu/ScreenCard.vue with the «in prova» look of TrialPanel,
// the accent edge on the plain surface, and the source line in the accent's text colour, so the
// card stops needing `violet-tint`; and the source line wraps to two lines instead of being cut
// (a locked card says why there). Everything else as in the component.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import type { ScreenCard } from '@/components/quick-menu/screenCards'
import { useSay } from '@/i18n/message'

const props = defineProps<{ card: ScreenCard }>()

const { t } = useI18n()
const say = useSay()
const name = computed(() => say(props.card.name))
const sub = computed(() => {
  const s = props.card.sub
  return s.level ? t(s.key, { level: say(s.level) }) : t(s.key)
})
</script>

<template>
  <div
    class="flex min-w-legacy-0 flex-col gap-legacy-4 rounded-legacy-card border bg-legacy-surface px-legacy-8 py-legacy-6"
    :class="card.trial ? 'border-legacy-accent-text' : 'border-legacy-line'"
  >
    <span class="truncate text-legacy-caption-inline text-legacy-ink-muted">{{ name }}</span>
    <div class="flex items-center gap-legacy-4">
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Step"
        :disabled="!card.prev"
        :aria-label="t('qm.prev', { name })"
      >
        <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      </Button>
      <span class="min-w-legacy-0 flex-1 truncate text-center font-legacy-semibold">
        {{ card.value ? say(card.value) : '' }}
      </span>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Step"
        :disabled="!card.next"
        :aria-label="t('qm.next', { name })"
      >
        <ChevronRight :size="16" :stroke-width="1.75" aria-hidden="true" />
      </Button>
    </div>
    <span
      class="line-clamp-2 text-legacy-overline-inline"
      :class="card.trial ? 'font-legacy-semibold text-legacy-accent-text' : 'text-legacy-ink-muted'"
    >
      {{ sub }}
    </span>
  </div>
</template>
