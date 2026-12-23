<script setup lang="ts">
// G12 «Tabella dei tasti» (mockup A «Pannello all'avvio»): the keys of the game over the game,
// for a computer. Two groups side by side when it is wide («Gioco», «Scorciatoie»), one under the
// other when narrow, shrunk to fit when low (never a scrollbar: useFitZoom). The title bar moves
// it, any corner resizes it (ResizeCorners), the arrow
// collapses it to the bar, the × hides it. It never takes the focus nor a press meant for the
// game: its buttons are out of the tab order, a press on it stops here, and the game goes on.
//
// No frame draws it (UX decision 35): the Tooltip's thick glass and edge with the Popover's radius,
// Low icon Buttons, the groups' headings the Kit's GroupLabel, the keys as Kbds pressed together
// (Kit «Kbd»: no «+»), the List's row texts.
import { computed, ref } from 'vue'
import { ChevronDown, ChevronUp, GripHorizontal, X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { GroupLabel } from '@/design-system/components/popover'
import ShortcutKeys from '@/components/controls/ShortcutKeys.vue'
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
    class="fixed z-overlay flex flex-col overflow-hidden rounded-lg border border-outline-variant font-sans text-ink glass-thick"
    :style="box.style.value"
    @pointerdown.stop
    @mousedown.prevent
  >
    <header
      class="flex h-(--d-ctl) flex-none cursor-grab touch-none items-center gap-1.5 pr-1 pl-2 select-none active:cursor-grabbing"
      @pointerdown="e => box.press('move', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <GripHorizontal class="icon size-(--d-icon) flex-none text-ink-muted" aria-hidden="true" />
      <h2
        class="m-0 min-w-0 flex-1 truncate text-(length:--d-label-fs) leading-(--d-label-lh) font-medium"
      >
        {{ title }}
      </h2>
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="box.collapsed.value ? ChevronDown : ChevronUp"
        :label="toggleLabel"
        tabindex="-1"
        @click="box.toggleCollapsed"
      />
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="X"
        :label="t('keyTable.hide')"
        tabindex="-1"
        @click="emit('hide')"
      />
    </header>

    <div
      v-if="!box.collapsed.value"
      ref="room"
      class="min-h-0 flex-1 overflow-hidden border-t border-outline-variant"
    >
      <div
        ref="list"
        class="grid content-start gap-x-4 gap-y-2 px-2 py-1.5"
        :class="columns === 2 ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <section v-for="g in groups" :key="g.id" class="flex min-w-0 flex-col">
          <GroupLabel v-if="headings" role="heading" aria-level="3">{{ g.title }}</GroupLabel>
          <p
            v-if="g.hint"
            class="m-0 py-0.5 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted tv:font-medium"
          >
            {{ g.hint }}
          </p>
          <div
            v-for="r in g.rows"
            :key="r.id"
            class="flex min-h-(--d-ctl-sm) items-center justify-between gap-2"
          >
            <span
              class="min-w-0 truncate text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-book"
              >{{ r.name }}</span
            >
            <ShortcutKeys v-if="r.keys.length" class="flex-none justify-end" :keys="r.keys" />
            <span
              v-else-if="r.text"
              class="flex-none text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-muted tv:font-book"
              >{{ r.text }}</span
            >
            <span
              v-else
              class="flex-none text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted tv:font-medium"
              >{{ t('controls.none') }}</span
            >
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
