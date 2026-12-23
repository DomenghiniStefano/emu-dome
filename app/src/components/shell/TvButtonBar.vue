<script setup lang="ts">
// The keys' bar at the bottom in TV mode (Kit «ButtonBar»): what the connected controller's
// buttons do here, each a ButtonHint with its glyph (TvGlyph), two pressed together in a KbdRow.
// Words only: the buttons do it, the bar never takes the focus. `onScrim`: over a Dialog's veil.
import type { HTMLAttributes } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { KbdRow } from '@/design-system/components/kbd'
import TvGlyph from './TvGlyph.vue'
import type { TvHint } from './tvHints'

defineProps<{ hints: TvHint[]; onScrim?: boolean; class?: HTMLAttributes['class'] }>()

const { t } = useI18n()
</script>

<template>
  <ButtonBar :label="t('tv.hint.keys')" :on-scrim="onScrim" :class="$props.class">
    <ButtonHint v-for="h in hints" :key="h.label">
      <KbdRow>
        <TvGlyph v-for="a in h.actions" :key="a" :action="a" />
      </KbdRow>
      <span>{{ t(h.label) }}</span>
    </ButtonHint>
  </ButtonBar>
</template>
