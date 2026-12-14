<script setup lang="ts">
// Tabs on Reka's TabsRoot (Kit «Tabs»). Activation is manual: moving the focus along the tabs (the
// arrows, or the controller through nav.ts's rule for Reka's roving focus) does not open one;
// Enter, A or a click does. L1 / R1 stay with the screen's `useNavScope(root, { tab })`.
import type { TabsRootEmits, TabsRootProps } from 'reka-ui'
import { TabsRoot, useForwardPropsEmits } from 'reka-ui'

const props = withDefaults(defineProps<TabsRootProps>(), { activationMode: 'manual' })
const emits = defineEmits<TabsRootEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <TabsRoot v-bind="forwarded">
    <slot />
  </TabsRoot>
</template>
