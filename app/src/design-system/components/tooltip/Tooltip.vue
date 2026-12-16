<script setup lang="ts">
// A tooltip on Reka's Tooltip, mounted while it shows, above its element (`anchor`), placed in the
// page's CSS px at any interface scale (lib/zoomed.ts) and pushed back in from a window edge. It
// hangs from the element, it does not wrap it: the element stays its component's root (a Button's
// `$el` stays the <button>), and useTooltip says when it shows. Reka's trigger is a hidden stand-in
// placed by `reference`, portaled with the content: Reka closes a tooltip whose trigger is inside
// anything that scrolls, and nav.ts scrolls the focused element into view right after focusing it.
// Reka's own dismissing (Esc, a press elsewhere) reaches the owner as `close`.
import { computed } from 'vue'
import {
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from 'reka-ui'
import { tokenPx, zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { TOOLTIP_EDGE, TOOLTIP_GAP, TOOLTIP_KBD, tooltipVariants } from './variants'

const props = defineProps<{
  anchor: HTMLElement
  text: string
  /** The keys that do the same (`['Ctrl', 'K']`), shown after the name. */
  shortcut?: string[]
}>()
const emit = defineEmits<{ close: [] }>()

const reference = computed(() => zoomedReference(props.anchor))
const boundary = zoomedBoundary()
</script>

<template>
  <TooltipProvider :delay-duration="0">
    <TooltipRoot :open="true" disable-hoverable-content @update:open="o => o || emit('close')">
      <TooltipPortal>
        <TooltipTrigger as="span" hidden :reference="reference" />
        <TooltipContent
          data-slot="ed-tooltip"
          side="top"
          :side-offset="tokenPx(TOOLTIP_GAP)"
          :collision-padding="tokenPx(TOOLTIP_EDGE)"
          :collision-boundary="boundary"
          :class="tooltipVariants()"
        >
          {{ text }}
          <KbdRow v-if="shortcut">
            <Kbd v-for="k in shortcut" :key="k" :class="TOOLTIP_KBD">{{ k }}</Kbd>
          </KbdRow>
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
