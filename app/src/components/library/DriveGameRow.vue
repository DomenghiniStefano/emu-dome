<script setup lang="ts">
// A game only on Google Drive as a row (package a02-004: «Solo su Google Drive», its «Scarica» an
// icon; a02-012: the empty library's list, «Scarica» in words). The row opens `open`.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis } from '@/design-system/components/button'
import type { RemoteDownload } from '@/design-system/components/game'
import { GameRow } from '@/design-system/components/game-row'
import { Progress } from '@/design-system/components/progress'
import { coverOf } from '@/components/cover/coverOf'
import type { CloudGame } from '@/emu'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'

const props = defineProps<{
  game: CloudGame
  download: RemoteDownload
  /** Of its file moving: undefined none, null unknown. */
  share?: number | null
  /** «Scarica» in words at this emphasis (the empty library). */
  emphasis?: ButtonEmphasis
}>()
const emit = defineEmits<{ open: []; download: []; stop: [] }>()
const { t } = useI18n()

const cover = computed(() => {
  const own = library.games.find(g => g.id === props.game.id)
  return own ? coverOf(own) : { title: props.game.title, color: '' }
})
const meta = computed(() => {
  const size = sizeLabel(props.game.size)
  return props.emphasis ? size : t('library.drive.size', { size })
})
</script>

<template>
  <GameRow
    v-bind="cover"
    :console="t(`consoleShort.${game.console}`)"
    :meta
    :download
    :download-emphasis="emphasis"
    @open="emit('open')"
    @download="emit('download')"
    @stop="emit('stop')"
  >
    <template #below>
      <Progress v-if="share !== undefined" :label="game.title" :value="share" />
    </template>
  </GameRow>
</template>
