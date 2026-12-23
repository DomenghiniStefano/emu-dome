<script setup lang="ts">
// One tab's content (Reka's TabsContent): the caller lays it out.
import type { TabsContentProps } from 'reka-ui'
import { TabsContent } from 'reka-ui'

const props = defineProps<TabsContentProps>()
</script>

<template>
  <TabsContent v-bind="props">
    <slot />
  </TabsContent>
</template>
