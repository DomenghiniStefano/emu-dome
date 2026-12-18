<script setup lang="ts">
// The rows of a quick menu page in one list (Kit `ed-list`; G10, G16): it keeps its height when the
// panel scrolls.
import { List } from '@/design-system/components/list'
</script>

<template>
  <List class="flex-none">
    <slot />
  </List>
</template>
