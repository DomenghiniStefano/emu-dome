<script setup lang="ts">
// «Dispositivi» (a10-010, a10-011): this device first («Questo computer», «Questo telefono»,
// «Questa TV») with how many games its library has, then every other device whose library list is
// on Drive, with how many of the games on the list it has (cloudGames.ts `otherDevices`, from the
// last list read: no other call to Drive). Each says when it last wrote its library list
// («aggiornato oggi», `cloud_devices`, filled by the same read), this device its name too. Until
// the list is read, the loading bar; a failed read says why with «Riprova» (the same list as
// «Giochi su Google Drive»). In TV the rows take the focus: the controller reads down the page
// with it.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Monitor, MonitorSmartphone, RefreshCw, Smartphone, Tv } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { emu, type CloudDevice } from '@/emu'
import { errorText, updatedLabel } from '@/i18n/labels'
import { ignore } from '@/lib/errors'
import { library } from '@/lib/library'
import { deviceUpdated, otherDevices } from './cloudGames'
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
const devices = ref<CloudDevice[]>([])
// Read again with each list of the games: the same read of Drive filled them.
watch(
  () => cloud.gamesAt,
  () =>
    ignore(
      emu.cloud.devices().then(d => (devices.value = d)),
      'the rows then say their games alone',
    ),
  { immediate: true },
)
/** A row's line: this device's name (the others' is their title), its games, when it wrote its
 * list. */
function sub(n: number, who: Parameters<typeof deviceUpdated>[1]): string {
  const name = 'thisDevice' in who ? devices.value.find(d => d.thisDevice)?.name : undefined
  const at = deviceUpdated(devices.value, who)
  const when = at === null ? undefined : updatedLabel(at)
  return [name, games(n), when].filter(Boolean).join(' · ')
}
const focusRow = computed(() => (uiMode.tv ? { tabindex: 0, 'data-ring': 'inset' } : {}))
</script>

<template>
  <List>
    <ListItem
      v-bind="focusRow"
      as="div"
      :icon="self.icon"
      :title="self.title"
      :sub="sub(library.games.length, { thisDevice: true })"
    />
    <template v-if="cloud.gamesLoaded">
      <ListItem
        v-for="d in others"
        :key="d.name"
        v-bind="focusRow"
        as="div"
        :icon="MonitorSmartphone"
        :title="d.name"
        :sub="sub(d.games, { name: d.name })"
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
