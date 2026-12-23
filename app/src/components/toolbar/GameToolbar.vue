<script setup lang="ts">
// The in-game toolbar (#245), on a computer: a slim `glass-bar` over the game with one toggle per
// overlay panel and the game's tools, «Altro» holding the tools that are not pinned; each a Low
// icon Button, its name and key in its Tooltip (UX decision 34: the Kit's parts, no frame of its
// own). At the top or the bottom it is centred and runs across; at the left or the right it runs
// up and down. Unlocked, a press on its empty part or its grip drags it, and it snaps to the nearest
// window edge on release (toolbarGeometry.ts). A right-click opens its options (ToolbarMenu). It
// never takes the focus nor a press meant for the game: its buttons are out of the tab order, a
// press on it stops here, and the game goes on. «Altro» is the Kit's Menu and a tool that opens a
// panel (saves, speed) hangs a Kit Popover from its button, or from «Altro» when it lives there;
// none of them gives the focus back to the bar on closing (Menu `returnFocus`, Popover `opener`).
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { Ellipsis, GripHorizontal, GripVertical } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Menu, MenuItem } from '@/design-system/components/menu'
import { Popover } from '@/design-system/components/popover'
import { isVertical, nearestEdge, type Edge, type Mode } from './toolbarGeometry'
import { ToolId } from './toolbarTools'
import type { ToolView } from './useToolbarTools'
import ToolbarButton from './ToolbarButton.vue'
import ToolbarMenu from './ToolbarMenu.vue'

const props = defineProps<{
  /** The pinned tools, then «Altro»'s. */
  bar: ToolView[]
  more: ToolView[]
  edge: Edge
  mode: Mode
  locked: boolean
  pins: readonly ToolId[]
}>()
const emit = defineEmits<{
  edge: [Edge]
  mode: [Mode]
  lock: [boolean]
  pin: [id: ToolId, on: boolean]
  /** The pointer is over the bar. */
  over: [boolean]
  /** Something keeps the bar up: a drag, a menu, a panel. */
  hold: [boolean]
  /** A panel is open: the game pauses and the interface has the input, as with the quick menu. */
  overlay: [boolean]
  /** A panel's foot asks for the quick menu («Altri slot e salvataggi», «Imposta le velocità»). */
  quickMenu: []
}>()
defineSlots<{ panel(props: { id: ToolId; close: () => void }): unknown }>()
const { t } = useI18n()

// ---- Layout: where it sits ----
const screen = ref({ width: window.innerWidth, height: window.innerHeight })
const measure = () => (screen.value = { width: window.innerWidth, height: window.innerHeight })
onMounted(() => window.addEventListener('resize', measure))
onUnmounted(() => window.removeEventListener('resize', measure))

/** The edge being dragged to; null at rest. */
const dragEdge = ref<Edge | null>(null)
const shownEdge = computed(() => dragEdge.value ?? props.edge)
const vertical = computed(() => isVertical(shownEdge.value))
const all = computed(() => [...props.bar, ...props.more])
const PLACE: Record<Edge, string> = {
  top: 'top-4 left-1/2 -translate-x-1/2 max-w-full flex-row',
  bottom: 'bottom-4 left-1/2 -translate-x-1/2 max-w-full flex-row',
  left: 'left-4 top-1/2 -translate-y-1/2 max-h-full flex-col',
  right: 'right-4 top-1/2 -translate-y-1/2 max-h-full flex-col',
}

/** Where «Altro» and the panels open: on a side edge beside the bar, toward the window's centre,
 * never over its buttons; on the top and the bottom edge as the Menu and the Popover place them. */
const POPUP: Record<Edge, { side?: 'left' | 'right'; align?: 'start' }> = {
  top: {},
  bottom: {},
  left: { side: 'right', align: 'start' },
  right: { side: 'left', align: 'start' },
}
const popup = computed(() => POPUP[props.edge])

// ---- Dragging to another edge (unlocked) ----
let drag: { pointer: number } | null = null
function press(e: PointerEvent) {
  const target = e.target as HTMLElement
  if (props.locked || e.button !== 0 || target.closest('button')) return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  drag = { pointer: e.pointerId }
  dragEdge.value = props.edge
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  dragEdge.value = nearestEdge({ x: e.clientX, y: e.clientY }, screen.value)
}
function release(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  const done = dragEdge.value
  drag = null
  dragEdge.value = null
  if (done && done !== props.edge) emit('edge', done)
}

// ---- The options (right-click) ----
const menuAt = ref<{ x: number; y: number } | null>(null)
function openMenu(e: MouseEvent) {
  menuAt.value = { x: e.clientX, y: e.clientY }
}

// ---- «Altro» and the panels ----
const moreOpen = ref(false)
const moreButton = ref<HTMLElement | null>(null)
/** «Altro» holds the game from opening until it has closed and its chosen entry has run
 * (the Menu's `closed`): the panel or the question that entry opens takes over with no gap. */
const moreHeld = ref(false)
watch(moreOpen, open => open && (moreHeld.value = true), { flush: 'sync' })
const panel = ref<ToolId | null>(null)
const panelAnchor = ref<HTMLElement | null>(null)
function openPanel(id: ToolId, anchor: HTMLElement) {
  if (panel.value === id) return closePanel()
  panel.value = id
  panelAnchor.value = anchor
}
function closePanel() {
  panel.value = null
}
const panelOpen = computed({
  get: () => panel.value !== null,
  set: open => open || closePanel(),
})
/** An entry of «Altro» chosen (the Menu has closed): its panel hangs from «Altro», else it acts. */
function runMore(tool: ToolView) {
  if (tool.panel && moreButton.value) openPanel(tool.id, moreButton.value)
  else tool.run()
}
/** The panel's title: the tool's name («Salvataggi», «Velocità»). */
const panelTitle = computed(() => all.value.find(tool => tool.id === panel.value)?.name ?? '')
/** The panel's foot: where the quick menu takes it further. */
const PANEL_MORE: Partial<Record<ToolId, MessageKey>> = {
  [ToolId.Slots]: 'qm.more',
  [ToolId.Speed]: 'qm.setSpeeds',
}
/** The panels whose row (five slots, three speeds with their factors) the 320 cannot hold. */
const WIDE: readonly ToolId[] = [ToolId.Slots, ToolId.Speed]
const panelAction = computed(() => {
  const key = panel.value ? PANEL_MORE[panel.value] : undefined
  if (!key) return undefined
  return {
    label: t(key),
    run: () => {
      closePanel()
      emit('quickMenu')
    },
  }
})

// A panel, «Altro» or the options open: the game pauses and the interface has the input, as with
// the quick menu, so Esc closes them and the keys wait; a drag only keeps the bar up.
const overlay = computed(() => panel.value !== null || moreHeld.value || menuAt.value !== null)
watch(overlay, o => emit('overlay', o))
watch(
  () => overlay.value || dragEdge.value !== null,
  held => emit('hold', held),
  { flush: 'sync' },
)
</script>

<template>
  <!-- The options hang from a point of the window: outside the bar, whose transform would become
       the containing block of that fixed point. -->
  <ToolbarMenu
    :at="menuAt"
    :edge="edge"
    :mode="mode"
    :locked="locked"
    :tools="all"
    :pins="pins"
    @close="menuAt = null"
    @edge="e => emit('edge', e)"
    @mode="m => emit('mode', m)"
    @lock="l => emit('lock', l)"
    @pin="(id, on) => emit('pin', id, on)"
  />
  <section
    data-toolbar
    :aria-label="t('toolbar.label')"
    class="glass-bar fixed z-overlay flex items-center gap-1 overflow-auto rounded-full p-1 select-none"
    :class="[PLACE[shownEdge], !locked && 'cursor-grab active:cursor-grabbing']"
    @pointerdown.stop="press"
    @pointermove.stop="move"
    @pointerup.stop="release"
    @pointercancel.stop="release"
    @pointerenter="emit('over', true)"
    @pointerleave="emit('over', false)"
    @mousedown.prevent
    @contextmenu.prevent="openMenu"
  >
    <component
      :is="vertical ? GripHorizontal : GripVertical"
      v-if="!locked"
      class="icon size-icon-sm text-ink-muted"
      aria-hidden="true"
    />
    <ToolbarButton
      v-for="tool in bar"
      :key="tool.id"
      :tool="tool"
      :open="panel === tool.id"
      @panel="a => openPanel(tool.id, a)"
    />

    <template v-if="more.length">
      <Menu
        v-model:open="moreOpen"
        :return-focus="false"
        :label="t('toolbar.more')"
        :title="t('toolbar.more')"
        v-bind="popup"
        @closed="moreHeld = false"
      >
        <template #trigger>
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Ellipsis"
            :label="t('toolbar.more')"
            data-tool="more"
            tabindex="-1"
            @click="(e: MouseEvent) => (moreButton = e.currentTarget as HTMLElement)"
          />
        </template>
        <MenuItem
          v-for="tool in more"
          :key="tool.id"
          :icon="tool.icon"
          :disabled="tool.disabled"
          :hint="tool.why ?? undefined"
          :checked="tool.pressed"
          :shortcut="tool.key ?? undefined"
          :data-tool="tool.id"
          @select="runMore(tool)"
          @pointerdown="tool.holds && tool.hold(true)"
          @pointerup="tool.holds && tool.hold(false)"
          @pointerleave="tool.holds && tool.hold(false)"
          >{{ tool.name }}</MenuItem
        >
      </Menu>
    </template>

    <Popover
      v-model:open="panelOpen"
      :opener="panelAnchor"
      :title="panelTitle"
      :action="panelAction"
      :wide="panel !== null && WIDE.includes(panel)"
      v-bind="popup"
    >
      <slot v-if="panel" name="panel" :id="panel" :close="closePanel" />
    </Popover>
  </section>
</template>
