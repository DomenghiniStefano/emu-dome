<script setup lang="ts">
// The grid of quick settings (Kit `ed-qset`): QuickSetting tiles in its slot. Four per row in the
// quick menu's bottom panel (`QuickMenuForm.Bottom`, the panel's own rule). The changes in trial are
// said by a neutral Banner beside it (the screen's).
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { QSET } from './variants'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <div data-slot="ed-qset" :class="cn(QSET, props.class)">
    <slot />
  </div>
</template>
