<script setup lang="ts">
// The Menu's panel (Kit `ed-menu`, `role="menu"`): its MenuItems and MenuSeparators. Menu puts it
// under Reka's DropdownMenuContent (`as-child`) on the desktop, where it is a nav scope (nav.ts):
// the first available item takes the focus, the steps stay among the items, B closes it and the
// focus goes back to the «…». In a Dialog (the phone, TV) the Dialog's scope holds it; the Kit
// draws it at rest.
import type { HTMLAttributes } from 'vue'
import { useTemplateRef } from 'vue'
import { injectDropdownMenuRootContext } from 'reka-ui'
import { focusInitial, useNavScope } from '@/nav'
import { cn } from '@/design-system/lib/cn'
import { INITIAL_FOCUS } from '@/design-system/components/overlay'
import { MENU } from './variants'

const props = defineProps<{ label: string; class?: HTMLAttributes['class'] }>()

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
    :class="cn(MENU, props.class)"
  >
    <slot />
  </div>
</template>
