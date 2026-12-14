<script setup lang="ts">
// One option (SettingSelectMenu `.option`): a control high, in the list's text colour, the highlighted one
// on surface-hover, the chosen one in accent text on accent-soft.
import type { SelectItemProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { SelectItem, SelectItemText } from 'reka-ui'
import { cn } from '@/design-system-legacy/lib/cn'

const props = defineProps<SelectItemProps & { class?: HTMLAttributes['class'] }>()

const delegated = computed(() => {
  const { class: _class, ...rest } = props
  return rest
})
</script>

<template>
  <SelectItem
    data-slot="select-item"
    v-bind="delegated"
    :class="
      cn(
        'flex h-legacy-control shrink-0 cursor-pointer items-center rounded-legacy-control px-legacy-8 font-legacy-sans text-legacy-body whitespace-nowrap text-inherit select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-legacy-locked data-[highlighted]:bg-legacy-surface-hover data-[state=checked]:bg-legacy-accent-soft data-[state=checked]:font-legacy-semibold data-[state=checked]:text-legacy-accent-text',
        props.class,
      )
    "
  >
    <SelectItemText>
      <slot />
    </SelectItemText>
  </SelectItem>
</template>
