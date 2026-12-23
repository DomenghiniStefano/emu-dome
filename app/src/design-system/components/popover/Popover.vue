<script setup lang="ts">
// A Popover (Kit «Popover»): a small panel beside its button (`trigger` slot; it gets
// `aria-haspopup="dialog"` and `aria-expanded`, and stays lit while it is open), its body in the
// default slot (controls with GroupLabels, or a List: the notifications), its choices worth at
// once, no «Applica». `action`: the one action of its foot («Ripristina»), `disabled` while it
// has nothing to do («Segna tutte come lette» with nothing unread), its `note` the reason the
// sheet says (the Dialog's `note`).
//
// Where it opens, by the density around its button (overlay.ts):
// - desktop: Reka's non-modal Popover under the button (its right edge on the button's, placed in
//   the page's CSS px at any interface zoom, lib/zoomed.ts), the action Low; Esc, B, a press
//   outside or Tab past its last control close it, and the focus goes back to the button (Kit);
// - phone, TV: a Dialog (the sheet, the TV panel) with the same body, its action Medium (the Kit
//   card's Secondary, the bell's r13-x03-p) unless it asks otherwise (`sheetEmphasis`: the
//   library's filters are Low, r02-l03-p); B is its safe exit.
// On opening the focus goes to the chosen value, else to the first control. The place is read
// each time it opens, as Menu's.
import { computed, ref, useTemplateRef, watch } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, Primitive } from 'reka-ui'
import type { PopoverContentProps } from 'reka-ui'
import { tokenPx, zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog } from '@/design-system/components/dialog'
import { INITIAL_FOCUS, inSheet } from '@/design-system/components/overlay'
import type { PopoverAction } from './popover'
import PopoverPanel from './PopoverPanel.vue'
import { POPOVER_ANCHOR, POPOVER_EDGE, POPOVER_FOOT_ACTION, POPOVER_GAP } from './variants'

// Ridisegno 29: `opener`, an element elsewhere the panel hangs from, in place of the `trigger` slot
// (the game's toolbar: one panel for its buttons and «Altro»'s entries, one at the pointer). That
// opener never had the focus (it stays with the game), so closing gives it back to nobody.
// `side` / `align`: where the desktop panel opens from its button (under it, right edges together,
// unless said otherwise: a toolbar on a side edge opens it beside the bar).
const props = withDefaults(
  defineProps<{
    title: string
    action?: PopoverAction
    opener?: HTMLElement | null
    /** Ridisegno 29: the panel 512 wide on the desktop (PopoverPanel). */
    wide?: boolean
    side?: PopoverContentProps['side']
    align?: PopoverContentProps['align']
  }>(),
  { side: 'bottom', align: 'end' },
)
const open = defineModel<boolean>('open', { default: false })

const anchor = useTemplateRef<HTMLElement>('anchor')
const sheet = ref(false)
// `sync`: decided before the open panel is drawn.
watch(open, now => now && (sheet.value = inSheet(anchor.value)), { flush: 'sync' })

const trigger = () => (props.opener !== undefined ? props.opener : anchor.value?.firstElementChild)
const reference = computed(() => {
  const el = open.value ? trigger() : null
  return el instanceof HTMLElement ? zoomedReference(el) : undefined
})
const boundary = zoomedBoundary()

const actions = computed(() =>
  props.action
    ? [{ ...props.action, emphasis: props.action.sheetEmphasis ?? ButtonEmphasis.Medium }]
    : [],
)

function onOpen(e: Event) {
  const target = e.target instanceof HTMLElement ? e.target : null
  const chosen = target?.querySelector<HTMLElement>(INITIAL_FOCUS)
  if (!chosen) return
  e.preventDefault()
  chosen.focus()
}
// The button is not Reka's trigger (Reka opens on a press, never on the click nav.ts sends): it
// toggles the panel on its click, so a press on it is not «outside». The focus moving out (Tab
// past the last control) closes it here: Reka would close it without giving the focus back.
function outside(e: CustomEvent<{ originalEvent: Event }>) {
  const target = e.detail.originalEvent.target
  if (target instanceof Node && trigger()?.contains(target)) return e.preventDefault()
  if (e.detail.originalEvent.type !== 'focusin') return
  e.preventDefault()
  // A Dialog opened from the panel («Elimina tutte»'s question) takes the focus over it: the
  // panel stays, the Dialog gives the focus back to it on closing.
  const layer = target instanceof Element ? target.closest('[role="dialog"]') : null
  const btn = trigger()
  if (layer && btn && !layer.contains(btn)) return
  open.value = false
}
// Tab on its last control: Reka's focus scope would loop back to the first; the Kit closes it
// (the focus goes back to the button, onClose). «Last» as Reka counts it (tabIndex 0 or more).
function onTab(e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return
  if (!(e.currentTarget instanceof HTMLElement)) return
  const tabbable = [...e.currentTarget.querySelectorAll<HTMLElement>('*')].filter(
    n => n.tabIndex >= 0 && !n.hidden && !n.matches(':disabled'),
  )
  if (e.target !== tabbable.at(-1)) return
  e.preventDefault()
  e.stopPropagation()
  open.value = false
}
// Every way out gives the focus back to the button (Kit «Esc o il clic fuori chiudono e riportano
// il focus al bottone»), as Menu.
function onClose(e: Event) {
  e.preventDefault()
  if (props.opener !== undefined) return
  const el = trigger()
  if (el instanceof HTMLElement && el.isConnected) el.focus()
}
</script>

<template>
  <span ref="anchor" :class="POPOVER_ANCHOR">
    <Primitive
      v-if="opener === undefined"
      as-child
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="open = !open"
    >
      <slot name="trigger" />
    </Primitive>
    <template v-if="sheet">
      <Dialog v-model:open="open" :title :actions :note="action?.disabled ? action.note : undefined"
        ><slot
      /></Dialog>
    </template>
    <PopoverRoot v-else v-model:open="open">
      <PopoverPortal>
        <PopoverContent
          as-child
          :side
          :align
          :side-offset="tokenPx(POPOVER_GAP)"
          :collision-padding="tokenPx(POPOVER_EDGE)"
          :collision-boundary="boundary"
          :reference
          @open-auto-focus="onOpen"
          @interact-outside="outside"
          @close-auto-focus="onClose"
          @keydown.capture="onTab"
        >
          <PopoverPanel :title :wide>
            <slot />
            <template v-if="action" #foot>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="action.icon"
                :disabled="action.disabled"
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
