<script setup lang="ts">
// The in-game toolbar (#245), on a computer: a slim glass bar over the game with one toggle per
// overlay panel and the game's tools, «Altro» holding the tools that are not pinned. At the top or
// the bottom it is centred and runs across; at the left or the right it runs up and down with the
// icons alone. Unlocked, a press on its empty part or its grip drags it, and it snaps to the nearest
// window edge on release (toolbarGeometry.ts). A right-click opens ToolbarMenu. It never takes the
// focus nor a press meant for the game: its buttons are out of the tab order, a press on it stops
// here, and the game goes on. A tool that opens a panel (saves, speed) hangs it from its button.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Ellipsis, GripHorizontal, GripVertical } from '@lucide/vue'
import { uiZoom } from '@/lib/appearance'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/design-system-legacy/components/dropdown-menu'
import { Kbd, KbdSize, KbdVariant } from '@/design-system-legacy/components/kbd'
import { Popover, PopoverContent } from '@/design-system-legacy/components/popover'
import { isVertical, nearestEdge, wordsFit, type Edge, type Mode } from './toolbarGeometry'
import type { ToolId } from './toolbarTools'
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
}>()
defineSlots<{ panel(props: { id: ToolId; close: () => void }): unknown }>()
const { t } = useI18n()

// ---- Layout: where it sits and whether the words fit ----
const screen = ref({ width: window.innerWidth, height: window.innerHeight })
const measure = () => (screen.value = { width: window.innerWidth, height: window.innerHeight })
onMounted(() => window.addEventListener('resize', measure))
onUnmounted(() => window.removeEventListener('resize', measure))

/** The edge being dragged to; null at rest. */
const dragEdge = ref<Edge | null>(null)
const shownEdge = computed(() => dragEdge.value ?? props.edge)
const vertical = computed(() => isVertical(shownEdge.value))
const all = computed(() => [...props.bar, ...props.more])
const words = computed(() =>
  wordsFit(
    shownEdge.value,
    { width: screen.value.width / uiZoom.value, height: screen.value.height / uiZoom.value },
    props.bar.length + (props.more.length > 0 ? 1 : 0),
  ),
)
const PLACE: Record<Edge, string> = {
  top: 'top-legacy-4 left-1/2 -translate-x-1/2 max-w-full flex-row',
  bottom: 'bottom-legacy-4 left-1/2 -translate-x-1/2 max-w-full flex-row',
  left: 'left-legacy-4 top-1/2 -translate-y-1/2 max-h-full flex-col',
  right: 'right-legacy-4 top-1/2 -translate-y-1/2 max-h-full flex-col',
}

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

// ---- The right-click menu ----
const menuAt = ref<{ x: number; y: number } | null>(null)
function openMenu(e: MouseEvent) {
  menuAt.value = { x: e.clientX, y: e.clientY }
}

// ---- «Altro» and the panels ----
const moreOpen = ref(false)
const moreButton = ref<HTMLElement | null>(null)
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
function runMore(tool: ToolView) {
  if (tool.panel && moreButton.value) openPanel(tool.id, moreButton.value)
  else tool.run()
}
const tip = (tool: ToolView) => (tool.key ? `${tool.name} · ${tool.key}` : tool.name)

// A panel, «Altro» or the right-click menu open: the game pauses and the interface has the input, as
// with the quick menu, so Esc closes them and the keys wait; a drag only keeps the bar up.
const overlay = computed(() => panel.value !== null || moreOpen.value || menuAt.value !== null)
watch(overlay, o => emit('overlay', o))
watch(
  () => overlay.value || dragEdge.value !== null,
  held => emit('hold', held),
  { flush: 'sync' },
)
</script>

<template>
  <!-- The menu hangs from a point of the window: outside the bar, whose transform would become the
       containing block of that fixed point. -->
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
    class="legacy-glass-thick fixed z-legacy-overlay flex items-center gap-legacy-2 overflow-auto p-legacy-2 select-none"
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
      class="flex-none text-legacy-ink-muted"
      :size="14"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <ToolbarButton
      v-for="tool in bar"
      :key="tool.id"
      :tool="tool"
      :words="words"
      @panel="a => openPanel(tool.id, a)"
    />

    <template v-if="more.length">
      <Button
        :variant="ButtonVariant.Toolbar"
        :size="words ? ButtonSize.Small : ButtonSize.IconSmall"
        :icon="Ellipsis"
        :label="words ? undefined : t('toolbar.more')"
        :aria-pressed="moreOpen"
        data-tool="more"
        tabindex="-1"
        @click="
          (e: MouseEvent) => {
            moreButton = e.currentTarget as HTMLElement
            moreOpen = !moreOpen
          }
        "
      >
        {{ t('toolbar.more') }}
      </Button>
      <DropdownMenu v-if="moreOpen" :open="true" @update:open="o => o || (moreOpen = false)">
        <DropdownMenuContent :anchor="moreButton" :aria-label="t('toolbar.more')">
          <DropdownMenuItem
            v-for="tool in more"
            :key="tool.id"
            :disabled="tool.disabled"
            @select="runMore(tool)"
          >
            <Button
              :variant="ButtonVariant.Menu"
              :size="ButtonSize.MenuItem"
              :icon="tool.icon"
              :aria-pressed="tool.pressed"
              :title="tip(tool)"
              @pointerdown="tool.holds && tool.hold(true)"
              @pointerup="tool.holds && tool.hold(false)"
            >
              {{ tool.name }}
              <Kbd v-if="tool.key" class="ml-auto" :variant="KbdVariant.Hint" :size="KbdSize.Small">
                {{ tool.key }}
              </Kbd>
              <span v-else-if="tool.why" class="ml-auto text-legacy-caption text-legacy-ink-muted">
                {{ tool.why }}
              </span>
            </Button>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </template>

    <Popover :open="panel !== null" @update:open="o => o || closePanel()">
      <PopoverContent :anchor="panelAnchor">
        <slot v-if="panel" name="panel" :id="panel" :close="closePanel" />
      </PopoverContent>
    </Popover>
  </section>
</template>
