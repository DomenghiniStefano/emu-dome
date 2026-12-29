<script setup lang="ts">
// The game details' Cloud row (#190), first in «Salvataggi» (the r03 frames do not draw it: kept,
// composed as a List of one ListItem): this game's saves on Google Drive, from this device's own
// sync state (useGameCloudSaves; opening the tab never calls Drive). Its icon (the state: synced,
// to look at, quiet), two lines (cloudSavesRow.ts) and one action: «Sincronizza ora», «Invia ora»
// (icon and words: a phone has no tooltip), «Scegli» (G04), or the way to Cloud to sign in. The
// action's button turns from the press until its answer. No row without sync in this build, or
// with the saves sync off. On the phone the action stands under the lines: beside them, at 360, its
// words cut them.
import { computed, toRef, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight, Cloud, CloudAlert, CloudCheck, CloudUpload, RefreshCw } from '@lucide/vue'
import type { LibraryGame } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { List, ListItem } from '@/design-system/components/list'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useSay } from '@/i18n/message'
import { saveWhenLabel, timeAgoLabel } from '@/i18n/labels'
import { noticeWhen } from '@/components/notifications/notifications'
import { cloudSavesView, type CloudRowTone } from './cloudSavesRow'
import { useGameCloudSaves } from './useGameCloudSaves'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** The Cloud section, to sign in. */
  cloud: []
}>()

const { t } = useI18n()
const say = useSay()
const { touchDensity } = useDeviceLayout()
const { saves, busy, sync, choose } = useGameCloudSaves(toRef(props, 'game'))

/** Under an hour «5 minuti fa», else «oggi alle 18:02». */
const when = (at: number) => noticeWhen(at, Date.now(), { ago: timeAgoLabel, time: saveWhenLabel })
const view = computed(() => (saves.value ? cloudSavesView(saves.value, when) : null))

const ICON: Record<CloudRowTone, Component> = { ok: CloudCheck, warn: CloudAlert, quiet: Cloud }
</script>

<template>
  <List v-if="view">
    <ListItem as="div" :icon="ICON[view.tone]" :title="say(view.title)" :sub="say(view.line)">
      <template #[touchDensity?`below`:`trail`]>
        <span :class="touchDensity && 'mt-1 flex'">
          <Button
            v-if="view.action === 'sync'"
            :size="ButtonSize.Small"
            :icon="RefreshCw"
            :busy="busy"
            @click="sync"
          >
            {{ t('details.cloud.syncNow') }}
          </Button>
          <Button
            v-else-if="view.action === 'send'"
            :size="ButtonSize.Small"
            :icon="CloudUpload"
            :busy="busy"
            @click="sync"
          >
            {{ t('details.cloud.send') }}
          </Button>
          <Button
            v-else-if="view.action === 'choose'"
            :size="ButtonSize.Small"
            :busy="busy"
            @click="choose"
          >
            {{ t('details.cloud.choose') }}
          </Button>
          <Button
            v-else
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="ChevronRight"
            :label="t('details.cloud.openCloud')"
            @click="emit('cloud')"
          />
        </span>
      </template>
    </ListItem>
  </List>
</template>
