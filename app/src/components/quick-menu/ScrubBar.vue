<script setup lang="ts">
// «Torna indietro» (#381, D1): a time bar over what the rewind keeps, in the pause. Moving it
// shows the game as it was that many seconds ago; «Riprendi» (or a quick save) goes on from
// there, anything else gives the moment back (Rust's `Command::Scrub`).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Slider } from '@/design-system-legacy/components/slider'

const props = defineProps<{
  /** The seconds the rewind holds: the bar's length. */
  seconds: number
}>()
/** The seconds back shown now, 0 = the moment the game paused. */
const back = defineModel<number>({ required: true })
const emit = defineEmits<{ scrub: [number] }>()
const { t } = useI18n()

const max = computed(() => Math.floor(props.seconds))
const position = computed({
  get: () => max.value - back.value,
  set: v => {
    back.value = max.value - v
    emit('scrub', back.value)
  },
})
const valueText = computed(() =>
  back.value === 0 ? t('qm.scrub.now') : t('qm.scrub.back', { s: back.value }),
)
</script>

<template>
  <div class="flex items-center gap-legacy-12">
    <span class="shrink-0 text-legacy-label">{{ t('qm.scrub.name') }}</span>
    <Slider
      v-model="position"
      class="min-w-legacy-0 flex-1"
      :max="max"
      :label="t('qm.scrub.name')"
      :value-text="valueText"
    />
    <span
      class="w-legacy-48 shrink-0 text-right text-legacy-caption text-legacy-ink-muted tabular-nums"
    >
      {{ valueText }}
    </span>
  </div>
</template>
