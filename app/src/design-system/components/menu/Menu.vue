<script setup lang="ts">
// A Menu (Kit «Menu», was DropdownMenu): the actions on one thing behind its «…» (the `trigger`
// slot: a Button with `Ellipsis`; it gets `aria-haspopup="menu"` and `aria-expanded`, and stays lit
// while the menu is open). Its MenuItems and MenuSeparators in the default slot.
//
// Where it opens, by the density around the «…» (overlay.ts):
// - desktop: Reka's DropdownMenu, the panel under the «…» (its right edge on the «…»'s, placed in
//   the page's CSS px at any interface zoom, lib/zoomed.ts); Esc, B, a press outside close it and
//   the focus goes back to the «…»;
// - phone, TV: a Dialog with the thing in its head (`title`, `meta`, the `thumb` slot: its cover),
//   the panel its body; B is its safe exit. In TV the screen opens it with Start (`open`), which
//   its ButtonBar shows; with the remote, A held. `label` names the menu («Azioni sul gioco»).
// A «…» inside a Dialog opens the desktop's panel at every density, over the Dialog: never a
// sheet over a sheet (DS.md §3).
// The first available item takes the focus on opening. The place is read each time it opens, so
// a screen that stays mounted while TV mode comes on opens the TV form.
import { provide, ref, useTemplateRef, watch } from 'vue'
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRoot, Primitive } from 'reka-ui'
import type { DropdownMenuContentProps } from 'reka-ui'
import { tokenPx, zoomedBoundary, zoomedReference } from '@/design-system/lib/zoomed'
import { Dialog } from '@/design-system/components/dialog'
import { inSheet } from '@/design-system/components/overlay'
import { MenuKey } from './menu'
import MenuPanel from './MenuPanel.vue'
import { MENU_ANCHOR, MENU_EDGE, MENU_FIT, MENU_GAP, MENU_OVER_DIALOG } from './variants'

// `note` (Ridisegno 20): a line under the items on why some are missing («Gli schermi si possono
// solo spostare e ridimensionare.»), the Kit's `ed-dialog__note` in the sheet, the panel's last
// line on the desktop.
// Ridisegno 29: `returnFocus` false, closing gives the focus back to nobody (the game's toolbar,
// whose «Altro» never takes the focus from the game). `closed` once the menu has closed and the
// chosen item's `select` has run: a screen that pauses the game while the menu is open holds it
// until then, so an item that opens a panel or asks first never lets the game run in between.
// `side` / `align`: where the desktop panel opens from the «…» (under it, right edges together,
// unless said otherwise: a toolbar on a side edge opens it beside the bar).
const props = withDefaults(
  defineProps<{
    label: string
    title: string
    meta?: string
    note?: string
    returnFocus?: boolean
    side?: DropdownMenuContentProps['side']
    align?: DropdownMenuContentProps['align']
  }>(),
  { returnFocus: true, side: 'bottom', align: 'end' },
)
const emit = defineEmits<{ closed: [] }>()
const open = defineModel<boolean>('open', { default: false })

const anchor = useTemplateRef<HTMLElement>('anchor')
const sheet = ref(false)
const overDialog = ref(false)
// `sync`: decided before the open menu is drawn.
watch(
  open,
  now => {
    if (!now) return
    overDialog.value = !!anchor.value?.closest('[data-slot="ed-dialog"]')
    sheet.value = !overDialog.value && inSheet(anchor.value)
  },
  { flush: 'sync' },
)

// An item chosen: the Menu closes, and the item's `select` runs once the focus is back on the «…»
// (`closed`), so a Dialog it opens is not robbed of the focus by the closing Menu and gives it
// back to the «…», not to the item that is gone.
let chosen: (() => void) | null = null
provide(MenuKey, {
  choose: run => {
    chosen = run
    open.value = false
  },
})
function closed() {
  const run = chosen
  chosen = null
  run?.()
  emit('closed')
}

const trigger = () => anchor.value?.firstElementChild
// Ridisegno 25f: the anchor is always set, the «…» read when it is measured. Reka's MenuContent
// forwards a prop to the panel only if it had a value when it was first drawn (`useForwardProps`
// lists the keys once, and the content is drawn while the menu is still closed): an anchor that
// arrived on opening never reached Floating UI, and the menu stayed unplaced above the window.
const reference = {
  get contextElement() {
    const el = trigger()
    return el instanceof HTMLElement ? el : undefined
  },
  getBoundingClientRect(): DOMRect {
    const el = trigger()
    return el instanceof HTMLElement ? zoomedReference(el).getBoundingClientRect() : new DOMRect()
  },
}
const boundary = zoomedBoundary()

const panel = useTemplateRef<InstanceType<typeof MenuPanel>>('panel')
function onOpen(e: Event) {
  e.preventDefault()
  panel.value?.focusFirst()
}
// The «…» is not Reka's trigger (Reka opens on a press or a key, never on the click nav.ts
// sends): it toggles the menu on its click, so a press on it is not «outside», and the focus goes
// back to it on closing.
function onClose(e: Event) {
  e.preventDefault()
  const el = trigger()
  if (props.returnFocus && el instanceof HTMLElement && el.isConnected) el.focus()
  closed()
}
function onPointerDownOutside(e: CustomEvent<{ originalEvent: PointerEvent }>) {
  const target = e.detail.originalEvent.target
  if (target instanceof Node && trigger()?.contains(target)) e.preventDefault()
}
</script>

<template>
  <span ref="anchor" :class="MENU_ANCHOR">
    <Primitive as-child aria-haspopup="menu" :aria-expanded="open" @click="open = !open">
      <slot name="trigger" />
    </Primitive>
    <template v-if="sheet">
      <Dialog v-model:open="open" :title :meta :note @closed="closed">
        <template v-if="$slots.thumb" #thumb><slot name="thumb" /></template>
        <MenuPanel :label><slot /></MenuPanel>
      </Dialog>
    </template>
    <DropdownMenuRoot v-else v-model:open="open">
      <DropdownMenuPortal>
        <DropdownMenuContent
          as-child
          :side
          :align
          :side-offset="tokenPx(MENU_GAP)"
          :collision-padding="tokenPx(MENU_EDGE)"
          :collision-boundary="boundary"
          :reference
          @open-auto-focus="onOpen"
          @close-auto-focus="onClose"
          @pointer-down-outside="onPointerDownOutside"
        >
          <MenuPanel ref="panel" :label :note :class="[MENU_FIT, overDialog && MENU_OVER_DIALOG]"
            ><slot
          /></MenuPanel>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </span>
</template>
