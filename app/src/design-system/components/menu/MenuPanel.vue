<script setup lang="ts">
// The Menu's panel (Kit `ed-menu`, `role="menu"`): its MenuItems and MenuSeparators. Menu puts it
// under Reka's DropdownMenuContent (`as-child`) on the desktop, where it is a nav scope (nav.ts):
// the first available item takes the focus, the steps stay among the items, B closes it and the
// focus goes back to the «…». In a Dialog (the phone, TV) the Dialog's scope holds it; the Kit
// draws it at rest.
import type { HTMLAttributes } from 'vue'
import { useId, useTemplateRef } from 'vue'
import { injectDropdownMenuRootContext } from 'reka-ui'
import { focusInitial, useNavScope } from '@/nav'
import { cn } from '@/design-system/lib/cn'
import { INITIAL_FOCUS } from '@/design-system/components/overlay'
import { FieldNote } from '@/design-system/components/field'
import { MENU, MENU_FIT, MENU_NOTE } from './variants'

// `note`: the Menu's line on why some items are missing, under them (Menu.vue); inside
// `role="menu"` a screen reader may skip it, so the menu names it as its description.
const props = defineProps<{ label: string; note?: string; class?: HTMLAttributes['class'] }>()
const noteId = useId()

const root = useTemplateRef<HTMLElement>('root')
const reka = injectDropdownMenuRootContext(null)
if (reka) useNavScope(root, { back: () => reka.onOpenChange(false) })

/** The first available item, once Reka has drawn the panel (Menu, on opening). */
function focusFirst() {
  const first = root.value?.querySelector<HTMLElement>(INITIAL_FOCUS)
  if (first) first.focus()
  else if (root.value) focusInitial(root.value)
}
defineExpose({ focusFirst })
</script>

<template>
  <div
    ref="root"
    data-slot="ed-menu"
    role="menu"
    :aria-label="label"
    :aria-describedby="note ? noteId : undefined"
    :class="cn(MENU, MENU_FIT, props.class)"
  >
    <slot />
    <div v-if="note" role="none" :class="MENU_NOTE">
      <FieldNote :id="noteId">{{ note }}</FieldNote>
    </div>
  </div>
</template>
