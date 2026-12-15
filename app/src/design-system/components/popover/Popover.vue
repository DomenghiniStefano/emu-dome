<script setup lang="ts">
// A Popover (Kit «Popover»): a small panel beside its button (`trigger` slot; it gets
// `aria-haspopup="dialog"` and `aria-expanded`, and stays lit while it is open), its body in the
// default slot (controls with GroupLabels, or a List: the notifications), its choices worth at
// once, no «Applica». `action`: the one action of its foot («Ripristina»).
//
// Where it opens, by the density around its button (overlay.ts):
// - desktop: Reka's non-modal Popover under the button (its right edge on the button's, placed in
//   the page's CSS px at any interface zoom, lib/zoomed.ts), the action Low; Esc, B or a press
//   outside close it, and so does Tab past its last control: the focus goes back to the button;
// - phone, TV: a Dialog (the sheet, the TV panel) with the same body, its action Medium since it
//   is the only one; B is its safe exit.
// On opening the focus goes to the chosen value, else to the first control.
// shortcut: the place is read from the density around the button at mount, as Menu's.
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, Primitive } from 'reka-ui'
import { tokenPx, zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog } from '@/design-system/components/dialog'
import { INITIAL_FOCUS, inSheet } from '@/design-system/components/overlay'
import type { PopoverAction } from './popover'
import PopoverPanel from './PopoverPanel.vue'
import { POPOVER_ANCHOR, POPOVER_EDGE, POPOVER_FOOT_ACTION, POPOVER_GAP } from './variants'

const props = defineProps<{ title: string; action?: PopoverAction }>()
const open = defineModel<boolean>('open', { default: false })

const anchor = useTemplateRef<HTMLElement>('anchor')
const sheet = ref(false)
onMounted(() => (sheet.value = inSheet(anchor.value)))

const trigger = () => anchor.value?.firstElementChild
const reference = computed(() => {
  const el = open.value ? trigger() : null
  return el instanceof HTMLElement ? zoomedReference(el) : undefined
})
const boundary = zoomedBoundary()

const actions = computed(() =>
  props.action ? [{ ...props.action, emphasis: ButtonEmphasis.Medium }] : [],
)

function onOpen(e: Event) {
  const target = e.target instanceof HTMLElement ? e.target : null
  const chosen = target?.querySelector<HTMLElement>(INITIAL_FOCUS)
  if (!chosen) return
  e.preventDefault()
  chosen.focus()
}
// The button is not Reka's trigger (Reka opens on a press, never on the click nav.ts sends): it
// toggles the panel on its click, so a press on it is not «outside». Tab past the last control
// moves the focus out: closed, and the focus goes back to the button, as on Esc and B.
let refocus = true
function outside(e: CustomEvent<{ originalEvent: Event }>) {
  const target = e.detail.originalEvent.target
  if (target instanceof Node && trigger()?.contains(target)) return e.preventDefault()
  refocus = e.detail.originalEvent.type === 'focusin'
  if (!refocus) return
  e.preventDefault()
  open.value = false
}
function onClose(e: Event) {
  e.preventDefault()
  const el = trigger()
  if (refocus && el instanceof HTMLElement && el.isConnected) el.focus()
  refocus = true
}
</script>

<template>
  <span ref="anchor" :class="POPOVER_ANCHOR">
    <Primitive as-child aria-haspopup="dialog" :aria-expanded="open" @click="open = !open">
      <slot name="trigger" />
    </Primitive>
    <template v-if="sheet">
      <Dialog v-model:open="open" :title :actions><slot /></Dialog>
    </template>
    <PopoverRoot v-else v-model:open="open">
      <PopoverPortal>
        <PopoverContent
          as-child
          side="bottom"
          align="end"
          :side-offset="tokenPx(POPOVER_GAP)"
          :collision-padding="tokenPx(POPOVER_EDGE)"
          :collision-boundary="boundary"
          :reference
          @open-auto-focus="onOpen"
          @interact-outside="outside"
          @close-auto-focus="onClose"
        >
          <PopoverPanel :title>
            <slot />
            <template v-if="action" #foot>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="action.icon"
                :class="POPOVER_FOOT_ACTION"
                @click="action.run()"
                >{{ action.label }}</Button
              >
            </template>
          </PopoverPanel>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </span>
</template>
