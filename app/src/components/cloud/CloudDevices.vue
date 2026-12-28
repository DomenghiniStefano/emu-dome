<script setup lang="ts">
// «Dispositivi» (a10-010, a10-011): this device first («Questo computer», «Questo telefono»,
// «Questa TV») with how many games its library has, then every other device whose library list is
// on Drive, with how many of the games on the list it has (cloudGames.ts `otherDevices`, from the
// last list read: no other call to Drive). The frames' «aggiornato oggi» is not known to EmuDome
// (Drive's lists carry no date read here): left out. Until the list is read, the loading bar; a
// failed read says why with «Riprova» (the same list as «Giochi su Google Drive»). In TV the rows
// take the focus: the controller reads down the page with it.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Monitor, MonitorSmartphone, RefreshCw, Smartphone, Tv } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { errorText } from '@/i18n/labels'
import { library } from '@/lib/library'
import { otherDevices } from './cloudGames'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'

const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
const { refresh } = useCloudGames()

const self = computed(() =>
  uiMode.tv
    ? { icon: Tv, title: t('cloud.devices.tv') }
    : touchDensity.value
      ? { icon: Smartphone, title: t('cloud.devices.phone') }
      : { icon: Monitor, title: t('cloud.devices.desk') },
)
const games = (n: number) => t('cloud.devices.games', { n }, n)
const others = computed(() => otherDevices(cloud.games))
const focusRow = computed(() => (uiMode.tv ? { tabindex: 0, 'data-ring': 'inset' } : {}))
</script>

<template>
  <List>
    <ListItem
      v-bind="focusRow"
      as="div"
      :icon="self.icon"
      :title="self.title"
      :sub="games(library.games.length)"
    />
    <template v-if="cloud.gamesLoaded">
      <ListItem
        v-for="d in others"
        :key="d.name"
        v-bind="focusRow"
        as="div"
        :icon="MonitorSmartphone"
        :title="d.name"
        :sub="games(d.games)"
      />
    </template>
  </List>
  <EmptyState
    v-if="!cloud.gamesLoaded && cloud.gamesError !== null && !cloud.gamesLoading"
    :shape="EmptyStateShape.Compact"
    :title="t('cloud.games.failed')"
    :text="errorText(cloud.gamesError)"
  >
    <template #actions>
      <Button :icon="RefreshCw" @click="refresh">{{ t('cloud.list.retry') }}</Button>
    </template>
  </EmptyState>
  <Progress v-else-if="!cloud.gamesLoaded" :label="t('cloud.games.loading')" />
</template>
