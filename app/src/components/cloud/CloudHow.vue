<script setup lang="ts">
// «Come funziona» (Trello #31), from the Cloud section's link: where the files go, when they move,
// what happens when a save changed on two devices, what never syncs, and the game files. A small
// dialog (B, Esc or «Chiudi» close it), so the section itself stays one short column.
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderLock, Gamepad2, MonitorSmartphone, RefreshCw, Split } from '@lucide/vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import FlowDialog from '@/components/game/FlowDialog.vue'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const POINTS: { key: string; icon: Component }[] = [
  { key: 'folder', icon: FolderLock },
  { key: 'when', icon: RefreshCw },
  { key: 'conflict', icon: Split },
  { key: 'device', icon: MonitorSmartphone },
  { key: 'games', icon: Gamepad2 },
]
</script>

<template>
  <FlowDialog :title="t('cloud.links.howTitle')" escape-closes @back="emit('close')">
    <ul class="m-0 flex list-none flex-col gap-8 p-0">
      <li v-for="p in POINTS" :key="p.key" class="flex gap-8">
        <component
          :is="p.icon"
          class="flex-none text-ink-muted"
          :size="18"
          :stroke-width="1.75"
          aria-hidden="true"
        />
        <span>{{ t(`cloud.how.${p.key}`) }}</span>
      </li>
    </ul>
    <template #actions>
      <Button :size="ButtonSize.Medium" data-nav-initial @click="emit('close')">
        {{ t('cloud.links.close') }}
      </Button>
    </template>
  </FlowDialog>
</template>
