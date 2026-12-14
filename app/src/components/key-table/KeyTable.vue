<script setup lang="ts">
// G12 «Tabella dei tasti» (mockup A «Pannello all'avvio»): the keys of the game over the game,
// for a computer. Two groups side by side when it is wide («Gioco», «Scorciatoie»), one under the
// other when narrow, shrunk to fit when low (never a scrollbar: useFitZoom). The title bar moves
// it, any corner resizes it (ResizeCorners), the arrow
// collapses it to the bar, the × hides it. It never takes the focus nor a press meant for the
// game: its buttons are out of the tab order, a press on it stops here, and the game goes on.
import { computed, ref } from 'vue'
import { ChevronDown, ChevronUp, GripHorizontal, X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Kbd, KbdSize } from '@/design-system-legacy/components/kbd'
import { columnsFor } from './keyTableGeometry'
import type { KeyGroup } from './keyTableRows'
import ResizeCorners from './ResizeCorners.vue'
import { useFitZoom } from './useFitZoom'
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
/** The columns before the list is measured (useFitZoom then lays it out to fit). */
const columns = computed(() => columnsFor(box.rect.value.width))
/** The room under the title bar and the list in it, shrunk to fit it. */
const room = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
useFitZoom(room, list, { columns: true })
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
    class="legacy-glass-thick fixed z-legacy-overlay flex flex-col overflow-hidden"
    :style="box.style.value"
    @pointerdown.stop
    @mousedown.prevent
  >
    <header
      class="flex h-legacy-titlebar flex-none cursor-grab touch-none items-center gap-legacy-6 pr-legacy-4 pl-legacy-8 select-none active:cursor-grabbing"
      @pointerdown="e => box.press('move', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <GripHorizontal
        class="flex-none text-legacy-ink-muted"
        :size="16"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <h2 class="m-legacy-0 min-w-legacy-0 flex-1 truncate text-legacy-label">{{ title }}</h2>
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
      ref="room"
      class="min-h-legacy-0 flex-1 overflow-hidden border-t border-legacy-line"
    >
      <div
        ref="list"
        class="grid content-start gap-x-legacy-16 gap-y-legacy-8 px-legacy-8 py-legacy-6"
        :class="columns === 2 ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <section v-for="g in groups" :key="g.id" class="flex min-w-legacy-0 flex-col">
          <h3
            v-if="headings"
            class="m-legacy-0 py-legacy-2 text-legacy-caption font-legacy-semibold text-legacy-ink-muted"
          >
            {{ g.title }}
          </h3>
          <p v-if="g.hint" class="m-legacy-0 py-legacy-2 text-legacy-caption text-legacy-ink-muted">
            {{ g.hint }}
          </p>
          <div
            v-for="r in g.rows"
            :key="r.id"
            class="flex min-h-legacy-control-sm items-center justify-between gap-legacy-8"
          >
            <span class="min-w-legacy-0 truncate text-legacy-body">{{ r.name }}</span>
            <Kbd :size="KbdSize.Small" class="flex-none">{{ r.chip }}</Kbd>
          </div>
        </section>
      </div>
    </div>

    <!-- The corners: where a press resizes. -->
    <ResizeCorners
      v-if="!box.collapsed.value"
      @press="(corner, e) => box.press('size', e, corner)"
      @move="box.move"
      @end="box.end"
    />
  </section>
</template>
