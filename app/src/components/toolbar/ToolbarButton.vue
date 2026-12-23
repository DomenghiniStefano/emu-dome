<script setup lang="ts">
// One tool on the toolbar's bar (#245; UX decision 34: Kit parts, a Low icon Button): the icon
// alone, its name (and why it cannot be used, when it cannot) its accessible name and Tooltip, its
// key in the Tooltip. A tool that stays on takes the pressed fill, never amber. Out of the tab
// order: it never takes the focus from the game. A press that holds (rewind) runs while the
// pointer is down and ends when it is let go, wherever.
import { computed } from 'vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import type { ToolView } from './useToolbarTools'

// `open`: its panel is open (a panel tool says it opens one, and stays lit while it is: Kit
// «Popover», `aria-expanded`).
const props = defineProps<{ tool: ToolView; open?: boolean }>()
/** A panel tool was pressed: its button, where the panel hangs from. */
const emit = defineEmits<{ panel: [anchor: HTMLElement] }>()

const label = computed(() =>
  props.tool.disabled && props.tool.why
    ? `${props.tool.name} · ${props.tool.why}`
    : props.tool.name,
)

function click(e: MouseEvent) {
  if (props.tool.panel) emit('panel', e.currentTarget as HTMLElement)
  else if (!props.tool.holds) props.tool.run()
}
function down(e: PointerEvent) {
  if (!props.tool.holds || props.tool.disabled || e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  props.tool.hold(true)
}
function up() {
  if (props.tool.holds) props.tool.hold(false)
}
</script>

<template>
  <Button
    :emphasis="ButtonEmphasis.Low"
    :size="ButtonSize.Small"
    :icon="tool.icon"
    :label="label"
    :shortcut="tool.key ? [tool.key] : undefined"
    :aria-pressed="tool.pressed"
    :aria-haspopup="tool.panel ? 'dialog' : undefined"
    :aria-expanded="tool.panel ? open : undefined"
    :disabled="tool.disabled"
    :data-tool="tool.id"
    tabindex="-1"
    @click="click"
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="up"
  />
</template>
