<script setup lang="ts">
// The game details' Cloud row (#190), first in «Salvataggi»: this game's saves on Google Drive,
// from this device's own sync state (useGameCloudSaves; opening the tab never calls Drive). Its
// icon, two lines (cloudSavesRow.ts) and one action: «Sincronizza ora», «Invia ora» (icon and
// words: a phone has no tooltip), «Scegli» (G04), or the way to Cloud to sign in. The
// action's button turns from the press until its answer. No row without sync in this build, or
// with the saves sync off.
import { computed, toRef, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight, CloudCheck, CloudAlert, Cloud, CloudUpload, RefreshCw } from '@lucide/vue'
import type { LibraryGame } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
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
const { saves, busy, sync, choose } = useGameCloudSaves(toRef(props, 'game'))

/** Under an hour «5 minuti fa», else «oggi alle 18:02». */
const when = (at: number) => noticeWhen(at, Date.now(), { ago: timeAgoLabel, time: saveWhenLabel })
const view = computed(() => (saves.value ? cloudSavesView(saves.value, when) : null))

const TONE: Record<CloudRowTone, { icon: Component; tile: string }> = {
  ok: { icon: CloudCheck, tile: 'bg-legacy-success-soft text-legacy-success' },
  warn: { icon: CloudAlert, tile: 'bg-legacy-warning-soft text-legacy-warning' },
  quiet: { icon: Cloud, tile: 'bg-legacy-surface-raised text-legacy-ink-muted' },
}
const tone = computed(() => (view.value ? TONE[view.value.tone] : null))
</script>

<template>
  <Card v-if="view && tone" class="flex-row items-center gap-legacy-10">
    <span
      :class="[
        'flex size-legacy-control flex-none items-center justify-center rounded-legacy-control',
        tone.tile,
      ]"
      aria-hidden="true"
    >
      <component :is="tone.icon" :size="16" :stroke-width="1.75" />
    </span>
    <div class="flex min-w-legacy-0 flex-1 flex-col">
      <span class="font-legacy-medium">{{ say(view.title) }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted">{{ say(view.line) }}</span>
    </div>
    <Button
      v-if="view.action === 'sync'"
      :variant="ButtonVariant.Soft"
      :size="ButtonSize.RowTool"
      :icon="RefreshCw"
      :loading="busy"
      class="flex-none"
      @click="sync"
    >
      {{ t('details.cloud.syncNow') }}
    </Button>
    <Button
      v-else-if="view.action === 'send'"
      :size="ButtonSize.RowTool"
      :icon="CloudUpload"
      :loading="busy"
      class="flex-none"
      @click="sync"
    >
      {{ t('details.cloud.send') }}
    </Button>
    <Button
      v-else-if="view.action === 'choose'"
      :size="ButtonSize.RowTool"
      :loading="busy"
      class="flex-none"
      @click="choose"
    >
      {{ t('details.cloud.choose') }}
    </Button>
    <Button
      v-else
      :variant="ButtonVariant.GhostRegular"
      :size="ButtonSize.IconRow"
      :icon="ChevronRight"
      :label="t('details.cloud.openCloud')"
      class="flex-none"
      @click="emit('cloud')"
    />
  </Card>
</template>
