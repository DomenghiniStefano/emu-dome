<script setup lang="ts">
// «Come funziona» (Trello #31; frames r10-y07): how the sync works in five rows of running text,
// each with its icon: where the files go, when they move, what happens when a save changed on two
// devices, what never syncs, and the game files. Nothing in it does anything.
import type { Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Folder, Gamepad2, MonitorSmartphone, RefreshCw, Split } from '@lucide/vue'
import { List, ListItem } from '@/design-system/components/list'
import { Text } from '@/design-system/components/text'

const { t } = useI18n()

const POINTS: { key: 'folder' | 'when' | 'conflict' | 'device' | 'games'; icon: Component }[] = [
  { key: 'folder', icon: Folder },
  { key: 'when', icon: RefreshCw },
  { key: 'conflict', icon: Split },
  { key: 'device', icon: MonitorSmartphone },
  { key: 'games', icon: Gamepad2 },
]
</script>

<template>
  <List>
    <ListItem v-for="p in POINTS" :key="p.key" as="div" :icon="p.icon">
      <Text>{{ t(`cloud.how.${p.key}`) }}</Text>
    </ListItem>
  </List>
</template>
