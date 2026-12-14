<script setup lang="ts">
// How the sync works, in five points (Trello #31): where the files go, when they move, what
// happens when a save changed on two devices, what never syncs, and the game files. Shown in
// «Come funziona» (CloudHowFold) and on the signed-out page (CloudSignedOut).
import type { Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FolderLock, Gamepad2, MonitorSmartphone, RefreshCw, Split } from '@lucide/vue'

const { t } = useI18n()

const POINTS: { key: 'folder' | 'when' | 'conflict' | 'device' | 'games'; icon: Component }[] = [
  { key: 'folder', icon: FolderLock },
  { key: 'when', icon: RefreshCw },
  { key: 'conflict', icon: Split },
  { key: 'device', icon: MonitorSmartphone },
  { key: 'games', icon: Gamepad2 },
]
</script>

<template>
  <ul class="m-legacy-0 flex list-none flex-col gap-legacy-8 p-legacy-0">
    <li v-for="p in POINTS" :key="p.key" class="flex gap-legacy-8">
      <component
        :is="p.icon"
        class="flex-none text-legacy-ink-muted"
        :size="18"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <span>{{ t(`cloud.how.${p.key}`) }}</span>
    </li>
  </ul>
</template>
