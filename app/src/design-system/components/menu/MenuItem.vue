<script setup lang="ts">
// One action of a Menu (Kit `ed-menu__item`, `role="menuitem"`): an optional Lucide `icon`, the
// words in the slot (ending with «…» when it opens another window before acting), and for an
// unavailable one (`disabled`) the reason in `hint`. `select` when it is chosen (a click, Enter,
// A), once the Menu has closed. Under Reka's menu (the desktop) Reka's item: highlighted under the pointer,
// skipped by the arrows when unavailable. In a Dialog (the phone, TV) a plain button the
// controller reaches; an unavailable one stays reachable by Tab, `aria-disabled`, its press stopped
// before any listener.
import type { Component } from 'vue'
import { inject, useId } from 'vue'
import { DropdownMenuItem, Primitive, injectDropdownMenuRootContext } from 'reka-ui'
import { ArrowUpRight, Check } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { Kbd } from '@/design-system/components/kbd'
import { SELECT_MARK, SELECT_MARK_GLYPH } from '@/design-system/components/select/variants'
import { TOOLTIP_KBD } from '@/design-system/components/tooltip'
import { MenuKey } from './menu'
import {
  MENU_CHECK,
  MENU_END,
  MENU_HINT,
  MENU_ICON,
  MENU_ITEM_JUMP,
  MENU_JUMP,
  MENU_JUMP_ICON,
  MENU_LABEL,
  MENU_TEXT,
  MenuItemTone,
  menuIconVariants,
  menuItemVariants,
} from './variants'

// Ridisegno 29: `checked`, an item that stays on (the game toolbar's «Altro»: Muto, A schermo
// intero): `menuitemcheckbox` with `aria-checked`, the Kit's chosen mark at its end while on. Absent: a plain action.
// `shortcut`: the key that does the same, a Kbd pushed to the row's end.
// Ridisegno 2 · 02: `jump`, the name of the section the item takes to (`ed-menu__jump`: «Gestisci
// cartelle» → «Impostazioni» ↗), drawn at the row's end and describing the item.
const props = withDefaults(
  defineProps<{
    icon?: Component
    tone?: MenuItemTone
    disabled?: boolean
    hint?: string
    checked?: boolean
    shortcut?: string
    jump?: string
  }>(),
  { tone: MenuItemTone.Neutral, checked: undefined },
)
const jumpId = useId()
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
      :role="checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
      data-slot="ed-menu__item"
      data-ring="inset"
      :aria-checked="checked === undefined ? undefined : checked"
      :aria-disabled="disabled || undefined"
      :aria-describedby="jump ? jumpId : undefined"
      :class="cn(menuItemVariants({ tone }), jump && MENU_ITEM_JUMP)"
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
      <span v-if="jump" data-slot="ed-menu__jump" :class="MENU_JUMP"
        ><span :id="jumpId">{{ jump }}</span
        ><ArrowUpRight :class="MENU_JUMP_ICON" aria-hidden="true"
      /></span>
      <span v-if="shortcut" :class="MENU_END"
        ><Kbd :class="TOOLTIP_KBD">{{ shortcut }}</Kbd></span
      >
      <span v-if="checked" data-slot="ed-menu__check" :class="MENU_END"
        ><span :class="cn(SELECT_MARK, MENU_CHECK)"
          ><Check :class="SELECT_MARK_GLYPH" aria-hidden="true" /></span
      ></span>
    </button>
  </component>
</template>
