<script setup lang="ts">
// A group of BindingRows (Kit «BindingRow»): a List named for a screen reader («Tasti del gioco»,
// «Scorciatoie»), with an optional BindingHead first. `under`: on the phone the key goes under the
// name, full width, and the head is not shown (the Shortcuts, whose names are sentences).
import { List } from '@/design-system/components/list'
import { BINDING_GROUP } from './variants'

defineProps<{ label: string; under?: boolean }>()
</script>

<template>
  <List
    role="group"
    :aria-label="label"
    :data-under="under ? 'true' : undefined"
    :class="BINDING_GROUP"
  >
    <slot />
  </List>
</template>
