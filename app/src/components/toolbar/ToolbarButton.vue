<script setup lang="ts">
// One tool on the toolbar's bar (#245): its icon, its words and its key (a Kbd), or the icon alone
// with the words and the key in its tooltip when the bar is narrow or vertical. A tool that stays on
// looks selected, never amber. Out of the tab order: it never takes the focus from the game. A
// press that holds (rewind) runs while the pointer is down and ends when it is let go, wherever.
import { computed } from 'vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Kbd, KbdSize, KbdVariant } from '@/design-system-legacy/components/kbd'
import type { ToolView } from './useToolbarTools'

const props = defineProps<{ tool: ToolView; words: boolean }>()
/** A panel tool was pressed: its button, where the panel hangs from. */
const emit = defineEmits<{ panel: [anchor: HTMLElement] }>()

const tip = computed(() =>
  props.tool.key ? `${props.tool.name} · ${props.tool.key}` : props.tool.name,
)

function click(e: MouseEvent) {
  if (props.tool.panel) emit('panel', e.currentTarget as HTMLElement)
  else if (!props.tool.holds) props.tool.run()
}
function down(e: PointerEvent) {
  if (!props.tool.holds || e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  props.tool.hold(true)
}
function up() {
  if (props.tool.holds) props.tool.hold(false)
}
</script>

<template>
  <Button
    :variant="ButtonVariant.Toolbar"
    :size="words ? ButtonSize.Small : ButtonSize.IconSmall"
    :icon="tool.icon"
    :label="words ? undefined : tip"
    :aria-pressed="tool.pressed"
    :disabled="tool.disabled"
    :title="words && tool.why ? tool.why : undefined"
    :data-tool="tool.id"
    tabindex="-1"
    @click="click"
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="up"
  >
    {{ tool.name }}
    <Kbd v-if="tool.key" :variant="KbdVariant.Hint" :size="KbdSize.Small">{{ tool.key }}</Kbd>
  </Button>
</template>
