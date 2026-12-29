<script setup lang="ts">
// «Come funziona» (a10-000 … a10-007, a10-018), the foot of Impostazioni › Cloud: how the sync
// works in five rows of running text (HowTo), each with its icon: where the files go, when they
// move, what happens when a save changed on two devices, what never syncs, and the game files.
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Folder, Gamepad2, Monitor, RefreshCw, Smartphone, Split } from '@lucide/vue'
import { HowTo } from '@/design-system/components/list'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'

const { t } = useI18n()
const { touchDensity } = useDeviceLayout()

const items = computed(() => {
  const phone = touchDensity.value && !uiMode.tv
  const here = t(phone ? 'cloud.here.phone' : 'cloud.here.desk')
  const points: { key: 'folder' | 'when' | 'conflict' | 'device' | 'games'; icon: Component }[] = [
    { key: 'folder', icon: Folder },
    { key: 'when', icon: RefreshCw },
    { key: 'conflict', icon: Split },
    { key: 'device', icon: phone ? Smartphone : Monitor },
    { key: 'games', icon: Gamepad2 },
  ]
  return points.map(p => ({ icon: p.icon, text: t(`cloud.how.${p.key}`, { here }) }))
})
</script>

<template>
  <HowTo :items="items" />
</template>
