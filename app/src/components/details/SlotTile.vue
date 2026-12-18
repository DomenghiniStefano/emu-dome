<script setup lang="ts">
// One quick-save slot (board «Salvataggi» V02; #59 item 3, the one slot component): a 4:3
// thumbnail, the name, the date, «Gioca da qui» and «…», each its icon alone (#104). Saves (V02) uses it, and so will Game
// details › Salvataggi (L05). An empty slot shows «Vuoto» (the quick menu's text) and no buttons. Its load
// button is neutral: amber is the page's main action only. `outdated`: the state was made by
// an older version of the emulator, «Potrebbe non caricarsi» under the date.
//
// The parent decides what «…» offers (V03): the Automatico slot has no Rinomina, Blocca, Elimina.
import { useI18n } from '@/i18n/typed'
import { Ellipsis, Play, TriangleAlert } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardPad } from '@/design-system-legacy/components/card'
import { cn } from '@/design-system-legacy/lib/cn'
import SaveThumb from '@/components/saves/SaveThumb.vue'

withDefaults(
  defineProps<{
    name: string
    /** The date, already as text; null when unknown. */
    when?: string | null
    thumbUrl?: string | null
    empty?: boolean
    outdated?: boolean
  }>(),
  { when: null, thumbUrl: null, empty: false, outdated: false },
)
const emit = defineEmits<{ play: []; more: [Event] }>()

const { t } = useI18n()
</script>

<template>
  <Card :pad="CardPad.Tight" class="min-w-legacy-0 gap-legacy-4">
    <SaveThumb
      :src="empty ? null : thumbUrl"
      :class="
        cn(
          'aspect-4/3 rounded-legacy-control',
          empty && 'border border-dashed border-legacy-line-strong bg-legacy-surface-raised',
        )
      "
    />
    <span class="font-legacy-semibold">{{ name }}</span>
    <span v-if="empty" class="text-legacy-caption text-legacy-ink-muted">{{ t('qm.empty') }}</span>
    <span v-else-if="when" class="text-legacy-caption text-legacy-ink-muted tabular-nums">{{
      when
    }}</span>
    <span
      v-if="outdated && !empty"
      class="inline-flex items-center gap-legacy-4 text-legacy-caption text-legacy-warning"
    >
      <TriangleAlert :size="12" :stroke-width="1.75" aria-hidden="true" />
      {{ t('saves.quick.mightNotLoad') }}
    </span>
    <!-- at the bottom: a row of tiles keeps its buttons on one line when one has a line more -->
    <span v-if="!empty" class="mt-auto flex gap-legacy-6 pt-legacy-2">
      <Button
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.IconRow"
        :icon="Play"
        icon-filled
        :label="t('saves.quick.load')"
        @click="emit('play')"
      />
      <Button
        :size="ButtonSize.IconRow"
        :icon="Ellipsis"
        :label="t('saves.slotMore')"
        @click="emit('more', $event)"
      />
    </span>
  </Card>
</template>
