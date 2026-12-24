<script setup lang="ts">
// One G09 setting as a quick setting (Kit «QuickSettings», frames r06-g09-schermi-e-immagine-*):
// its name, ‹ value ›, and where the value comes from; «In prova» marked before that line; locked,
// no arrows and the reason instead. What it says is screenCards.ts's.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useSay } from '@/i18n/message'
import { QuickSetting } from '@/design-system/components/quick-settings'
import type { ScreenCard } from './screenCards'

const props = defineProps<{ card: ScreenCard }>()

const { t } = useI18n()
const say = useSay()
const sub = computed(() => {
  const s = props.card.sub
  const line = s.level ? t(s.key, { level: say(s.level) }) : t(s.key)
  // The card's note goes after its source / lock line, never in its place.
  return props.card.note ? `${line} · ${t(props.card.note)}` : line
})
</script>

<template>
  <QuickSetting
    :name="say(card.name)"
    :value="card.value ? say(card.value) : ''"
    :origin="card.locked ? undefined : sub"
    :locked="card.locked ? sub : undefined"
    :trial="card.trial"
    :first="!card.prev"
    :last="!card.next"
    @previous="card.prev?.()"
    @next="card.next?.()"
  />
</template>
