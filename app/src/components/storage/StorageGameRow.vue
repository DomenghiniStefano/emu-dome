<script setup lang="ts">
// «Giochi, dal più pesante» (S1 / S2, the owner's answer A): the cover, the title, the square
// console tag, the size, and where the game is: the square «SU DRIVE» tag for a game EmuDome
// downloaded that Drive has too («Togli dal telefono»), «In <cartella>» for a game of the user's
// folders («Apri la cartella» where the system can show it). EmuDome never deletes a user's
// file. The removal keeps its words (#230: it takes something away); «Apri la cartella» is
// the icon alone, its words as name and tooltip (#104: repeated on every row).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FolderOpen, Trash2 } from '@lucide/vue'
import type { StorageGame } from '@/emu'
import { Badge, BadgeVariant } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import GameCover, { type CoverGame } from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import type { GameAction } from './storage'

const props = defineProps<{
  game: StorageGame
  action: GameAction
  busy: boolean
  /** This game's folder is being opened: its button turns. */
  opening?: boolean
  /** «Togli dal telefono», or «… da questo dispositivo» off the phone. */
  removeLabel: string
}>()
const emit = defineEmits<{ remove: []; openFolder: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

const cover = computed<CoverGame>(
  () =>
    library.games.find(g => g.id === props.game.id) ?? {
      console: props.game.console,
      title: props.game.title,
      colour: 'var(--legacy-surface-raised)',
      cover: 'generated',
      coverUrl: null,
    },
)
const where = computed(() => {
  const l = props.game.location
  if (l.kind === 'app') return null
  return l.name
    ? t('storage.page.inFolder', { folder: streamer.folder(l.name) })
    : t('storage.page.inYourFolder')
})
</script>

<template>
  <li
    class="flex items-center gap-legacy-8 px-legacy-10 py-legacy-6 not-first:border-t not-first:border-legacy-line"
  >
    <GameCover
      class="flex-none"
      :game="cover"
      :size="CoverSize.Thumb"
      :badge="false"
      :title="false"
    />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
      <span class="truncate font-legacy-medium">{{ game.title }}</span>
      <span
        class="flex min-w-legacy-0 items-center gap-legacy-6 text-legacy-caption text-legacy-ink-muted tabular-nums"
      >
        <Badge>{{ t(`consoleShort.${game.console}`) }}</Badge>
        <span class="flex-none">{{ sizeLabel(game.size) }}</span>
        <Badge v-if="action === 'remove'" :variant="BadgeVariant.Success">
          {{ t('storage.page.onDrive') }}
        </Badge>
        <span v-else-if="where" class="truncate">{{ where }}</span>
      </span>
    </div>
    <Button
      v-if="action === 'remove'"
      class="flex-none"
      :size="ButtonSize.RowTool"
      :icon="Trash2"
      :disabled="busy"
      @click="emit('remove')"
    >
      {{ removeLabel }}
    </Button>
    <Button
      v-else-if="action === 'openFolder'"
      :size="ButtonSize.IconRow"
      :icon="FolderOpen"
      :label="t('storage.page.openFolder')"
      :loading="opening"
      @click="emit('openFolder')"
    />
  </li>
</template>
