<script setup lang="ts" generic="T">
// The slots in a column (DS.md §4 «SlotTile · SlotRow · SlotStrip», `ed-slotlist`): the full ones
// from the newest to the oldest, the automatic one included, the free one last; the order is the
// screen's (by the last save), the list never sorts. Each item drawn by the `row` slot (a SlotRow,
// given `hidden` and its index).
//
// - `Menu` (the quick menu's «Tutti gli slot»): the caller makes the list its radio group (a
//   ChoiceGroup `as-child` over it, named «Slot»); each row a radio (SlotRow `value`). After a save
//   the screen puts the saved slot first: each row that changes place moves there (FLIP,
//   `ed-slot-move` from where it was, 280), and the list takes no taps meanwhile (`is-reordering`),
//   so a tap never lands on the wrong row. «Riduci le animazioni»: a 120 fade.
// - `Game` (the game's details, `ed-slotlist--game`, a list named by `labelledby`): the 3 newest,
//   then «Mostra altri N» / «Mostra un altro», open «Mostra meno», with `aria-expanded` and
//   `aria-controls`; in TV, A on it takes the focus to the first slot it showed.
// - `compact`: the rows of the phone's quick menu sheet and drawer (64 · 56; the game's list on
//   the phone is always so).
import type { HTMLAttributes } from 'vue'
import { computed, nextTick, onBeforeUnmount, provide, ref, toRef, useId, watch } from 'vue'
import { ChevronDown, ChevronUp } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { cn } from '@/design-system/lib/cn'
import { pageZoom } from '@/design-system/lib/zoomed'
import { useDsTexts } from '@/design-system/lib/texts'
import { SLOT_LIST_FORM, flipFrom, slotHidden, slotsMore } from './slotList'
import {
  SLOT_LIST_BLOCK,
  SLOT_LIST_MORE,
  SLOT_MOVE,
  SLOT_MOVE_MS,
  SLOTS_SHOWN,
  SlotListForm,
  slotListVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    items: readonly T[]
    itemKey: (item: T) => string | number
    form?: SlotListForm
    compact?: boolean
    /** The game's list: the id of its block's title. */
    labelledby?: string
    /** «Mostra altri N»'s full name («Mostra altri 2 salvataggi rapidi»): the screen's words. */
    moreLabel?: (n: number) => string
    /** Open, its full name («Mostra meno salvataggi rapidi»): the screen's words. */
    lessLabel?: string
    class?: HTMLAttributes['class']
  }>(),
  { form: SlotListForm.Menu },
)
defineSlots<{ row(props: { item: T; index: number; hidden: boolean }): unknown }>()
provide(SLOT_LIST_FORM, toRef(props, 'form'))

const texts = useDsTexts()
const id = useId()
const list = ref<HTMLElement | null>(null)
const open = ref(false)
const game = computed(() => props.form === SlotListForm.Game)
const more = computed(() => slotsMore(props.form, props.items.length))

async function toggle() {
  open.value = !open.value
  if (!open.value || document.documentElement.dataset.layout !== 'tv') return
  await nextTick()
  const first = list.value?.children[SLOTS_SHOWN]
  first?.querySelector<HTMLElement>('[data-slot=ed-slotrow__hit]')?.focus()
}

// FLIP: the rows' places before the new order is drawn, then each moved row starts from there.
const reordering = ref(false)
let still: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.items.map(props.itemKey),
  (now, before) => {
    if (!list.value || before === undefined || now.join() === before.join()) return
    const rows = [...list.value.children] as HTMLElement[]
    const was = new Map(rows.map(r => [r, r.getBoundingClientRect()]))
    void nextTick(() => {
      for (const row of [...(list.value?.children ?? [])] as HTMLElement[]) {
        const from = flipFrom(was.get(row), row.getBoundingClientRect(), pageZoom())
        if (!from) continue
        row.style.setProperty('--slot-from-x', `${from.x}px`)
        row.style.setProperty('--slot-from-y', `${from.y}px`)
        row.classList.remove(SLOT_MOVE)
        void row.offsetWidth // a new animation even if one was running
        row.classList.add(SLOT_MOVE)
        row.addEventListener('animationend', () => row.classList.remove(SLOT_MOVE), { once: true })
      }
      reordering.value = true
      clearTimeout(still)
      still = setTimeout(() => (reordering.value = false), SLOT_MOVE_MS)
    })
  },
  { flush: 'pre' },
)
onBeforeUnmount(() => clearTimeout(still))

const listClass = computed(() =>
  cn(slotListVariants({ reordering: reordering.value }), !game.value && props.class),
)
</script>

<template>
  <div v-if="game" :class="cn(SLOT_LIST_BLOCK, props.class)">
    <div
      :id="id"
      ref="list"
      data-slot="ed-slotlist"
      data-slot-list="game"
      data-slot-rows="compact"
      role="list"
      :aria-labelledby="labelledby"
      :class="listClass"
    >
      <template v-for="(item, index) in items" :key="itemKey(item)">
        <slot name="row" :item :index :hidden="slotHidden(form, open, index)" />
      </template>
    </div>
    <Button
      v-if="more > 0"
      data-slot="ed-slotlist__more"
      :emphasis="ButtonEmphasis.Low"
      :icon="open ? ChevronUp : ChevronDown"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="id"
      :aria-label="open ? lessLabel : moreLabel?.(more)"
      :class="SLOT_LIST_MORE"
      @click="toggle"
      >{{ open ? texts.slotShowLess : texts.slotShowMore(more) }}</Button
    >
  </div>
  <div
    v-else
    ref="list"
    data-slot="ed-slotlist"
    :data-slot-rows="compact ? 'compact' : undefined"
    :class="listClass"
  >
    <template v-for="(item, index) in items" :key="itemKey(item)">
      <slot name="row" :item :index :hidden="false" />
    </template>
  </div>
</template>
