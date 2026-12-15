<script setup lang="ts">
// One action of a Menu (Kit `ed-menu__item`, `role="menuitem"`): an optional Lucide `icon`, the
// words in the slot (ending with «…» when it opens another window before acting), and for an
// unavailable one (`disabled`) the reason in `hint`. `select` when it is chosen (a click, Enter,
// A), once the Menu has closed. Under Reka's menu (the desktop) Reka's item: highlighted under the pointer,
// skipped by the arrows when unavailable. In a Dialog (the phone, TV) a plain button the
// controller reaches; an unavailable one stays reachable by Tab, `aria-disabled`, its press stopped
// before any listener.
import type { Component } from 'vue'
import { inject } from 'vue'
import { DropdownMenuItem, Primitive, injectDropdownMenuRootContext } from 'reka-ui'
import { MenuKey } from './menu'
import {
  MENU_HINT,
  MENU_ICON,
  MENU_LABEL,
  MENU_TEXT,
  MenuItemTone,
  menuIconVariants,
  menuItemVariants,
} from './variants'

const props = withDefaults(
  defineProps<{ icon?: Component; tone?: MenuItemTone; disabled?: boolean; hint?: string }>(),
  { tone: MenuItemTone.Neutral },
)
const emit = defineEmits<{ select: [] }>()

const reka = injectDropdownMenuRootContext(null)
const menu = inject(MenuKey, null)
// The Menu closes, then `select` runs (menu.ts); a MenuPanel drawn at rest just says it.
const run = () => (menu ? menu.choose(() => emit('select')) : emit('select'))

// In a Dialog the press is ours; under Reka's menu Reka chooses (`select`), and the Menu closes
// in place of Reka.
function choose(e: MouseEvent) {
  if (reka) return
  if (props.disabled) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  run()
}
function rekaSelect(e: Event) {
  if (menu) e.preventDefault()
  run()
}
// nav.ts sends A to a menu item as Enter (`ownsEnter`), which a synthetic key does not turn into
// a click: ours, once (the native one stopped).
function enter(e: KeyboardEvent) {
  if (reka || e.key !== 'Enter') return
  e.preventDefault()
  if (e.currentTarget instanceof HTMLElement) e.currentTarget.click()
}
</script>

<template>
  <component
    :is="reka ? DropdownMenuItem : Primitive"
    as-child
    v-bind="reka ? { disabled } : {}"
    @select="rekaSelect"
  >
    <button
      type="button"
      role="menuitem"
      data-slot="ed-menu__item"
      data-ring="inset"
      :aria-disabled="disabled || undefined"
      :class="menuItemVariants({ tone })"
      @click.capture="choose"
      @keydown="enter"
    >
      <span v-if="icon" :class="menuIconVariants({ tone })"
        ><component :is="icon" :class="MENU_ICON" aria-hidden="true"
      /></span>
      <span data-slot="ed-menu__label" :class="MENU_LABEL">
        <span :class="MENU_TEXT"><slot /></span>
        <span v-if="disabled && hint" data-slot="ed-menu__hint" :class="MENU_HINT">{{ hint }}</span>
      </span>
    </button>
  </component>
</template>
