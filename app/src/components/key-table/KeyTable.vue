<script setup lang="ts">
// G12 «Tabella dei tasti» (mockup A «Pannello all'avvio»): the keys of the game over the game,
// for a computer. Two groups side by side when it is wide («Gioco», «Scorciatoie»), one under the
// other when narrow, scrolling when low. The title bar moves it, the corner resizes it, the arrow
// collapses it to the bar, the × hides it. It never takes the focus nor a press meant for the
// game: its buttons are out of the tab order, a press on it stops here, and the game goes on.
import { computed } from 'vue'
import { ChevronDown, ChevronUp, GripHorizontal, MoveDiagonal2, X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Kbd, KbdSize } from '@/design-system/components/kbd'
import { columnsFor } from './keyTableGeometry'
import type { KeyGroup } from './keyTableRows'
import { useKeyTableBox } from './useKeyTableBox'

const props = defineProps<{
  title: string
  groups: KeyGroup[]
  /** Where it was left; null the first time. */
  placement: KeyTablePlacement | null
}>()
const emit = defineEmits<{ place: [placement: KeyTablePlacement]; hide: [] }>()
const { t } = useI18n()

const box = useKeyTableBox(
  () => props.placement,
  p => emit('place', p),
)
const columns = computed(() => columnsFor(box.rect.value.width))
/** A single group needs no heading of its own: the title bar says it. */
const headings = computed(() => props.groups.length > 1)
const toggleLabel = computed(() =>
  box.collapsed.value ? t('keyTable.expand') : t('keyTable.collapse'),
)
</script>

<template>
  <section
    data-key-table
    :aria-label="title"
    class="glass-thick fixed z-overlay flex flex-col overflow-hidden"
    :style="box.style.value"
    @pointerdown.stop
    @mousedown.prevent
  >
    <header
      class="flex h-titlebar flex-none cursor-grab touch-none items-center gap-6 pr-4 pl-8 select-none active:cursor-grabbing"
      @pointerdown="e => box.press('move', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <GripHorizontal
        class="flex-none text-ink-muted"
        :size="16"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <h2 class="m-0 min-w-0 flex-1 truncate text-label">{{ title }}</h2>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.IconSmall"
        :icon="box.collapsed.value ? ChevronDown : ChevronUp"
        :label="toggleLabel"
        tabindex="-1"
        @click="box.toggleCollapsed"
      />
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.IconSmall"
        :icon="X"
        :label="t('keyTable.hide')"
        tabindex="-1"
        @click="emit('hide')"
      />
    </header>

    <div
      v-if="!box.collapsed.value"
      class="grid min-h-0 flex-1 content-start gap-x-16 gap-y-8 overflow-auto border-t border-line px-8 py-6"
      :class="columns === 2 ? 'grid-cols-2' : 'grid-cols-1'"
    >
      <section v-for="g in groups" :key="g.id" class="flex min-w-0 flex-col">
        <h3 v-if="headings" class="m-0 py-2 text-caption font-semibold text-ink-muted">
          {{ g.title }}
        </h3>
        <p v-if="g.hint" class="m-0 py-2 text-caption text-ink-muted">{{ g.hint }}</p>
        <div
          v-for="r in g.rows"
          :key="r.id"
          class="flex min-h-control-sm items-center justify-between gap-8"
        >
          <span class="min-w-0 truncate text-body">{{ r.name }}</span>
          <Kbd :size="KbdSize.Small" class="flex-none">{{ r.chip }}</Kbd>
        </div>
      </section>
    </div>

    <!-- The corner: where a press resizes. -->
    <span
      v-if="!box.collapsed.value"
      class="absolute right-0 bottom-0 flex size-20 cursor-nwse-resize touch-none items-center justify-center"
      aria-hidden="true"
      @pointerdown="e => box.press('size', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <MoveDiagonal2 class="text-ink-muted" :size="14" :stroke-width="1.75" />
    </span>
  </section>
</template>
