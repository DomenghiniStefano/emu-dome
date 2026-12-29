<script setup lang="ts">
// The empty library with games on Google Drive (package SCHERMATE.md 02 «E02 senza giochi
// locali», a02-012): `ed-illo--cloud`, the games with «Scarica» (the first one the High), then
// «Scegli una cartella…».
import { FolderOpen } from '@lucide/vue'
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import type { RemoteDownload } from '@/design-system/components/game'
import { List } from '@/design-system/components/list'
import { tvLibraryAt } from '@/components/library/tv/tvLibraryAt'
import type { CloudGame } from '@/emu'
import DriveGameRow from './DriveGameRow.vue'
import { EMPTY } from './variants'

defineProps<{
  games: readonly CloudGame[]
  download: (g: CloudGame) => RemoteDownload
  share: (g: CloudGame) => number | null | undefined
  error: string | null
  phone: boolean
  choosing?: boolean
}>()
const emit = defineEmits<{
  open: [CloudGame]
  download: [CloudGame]
  stop: [CloudGame]
  chooseFolder: []
}>()
const { t } = useI18n()
// The TV keys' bar names what its buttons do, not a cover's keys (as L02).
onMounted(() => (tvLibraryAt.value = 'empty'))
onBeforeUnmount(() => (tvLibraryAt.value = 'cover'))
</script>

<template>
  <EmptyState
    :shape="EmptyStateShape.Page"
    :illo="IlloScene.Cloud"
    :illo-size="IlloSize.Xl"
    :title="t(phone ? 'library.drive.emptyPhone' : 'library.drive.empty')"
    :text="t('library.drive.emptyText')"
    :class="EMPTY"
  >
    <template #list>
      <List>
        <DriveGameRow
          v-for="(g, i) in games"
          :key="g.id"
          :game="g"
          :download="download(g)"
          :share="share(g)"
          :emphasis="i === 0 ? ButtonEmphasis.High : ButtonEmphasis.Medium"
          @open="emit('open', g)"
          @download="emit('download', g)"
          @stop="emit('stop', g)"
        />
      </List>
    </template>
    <template #actions>
      <Button :icon="FolderOpen" :busy="choosing" @click="emit('chooseFolder')">{{
        t('library.chooseFolder')
      }}</Button>
    </template>
    <template #foot>
      {{ t(phone ? 'library.drive.footPhone' : 'library.drive.foot') }}
      <FieldNote v-if="error" :tone="NoteTone.Error" role="alert">{{ error }}</FieldNote>
    </template>
  </EmptyState>
</template>
