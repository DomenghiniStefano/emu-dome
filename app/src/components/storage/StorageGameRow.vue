<script setup lang="ts">
// «Giochi, dal più pesante» (r12-t01 frames): a ListItem with the game's small cover, its title,
// «<console> · <where>» under it (where: «Su Drive» for a game EmuDome downloaded that Drive has
// too, «In <cartella>» for a game of the user's folders), and at its end the size and the action:
// «Togli dal telefono» / «… da questo computer» (Low·Danger, its words: it takes something away)
// or «Apri la cartella» (Low, the icon alone, its words as name and tooltip), each named with the
// game. EmuDome never deletes a user's file. On the desktop the sizes and the actions keep one
// column each down the list (`--d-storage-trail`, the frame's 72 · 236).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FolderOpen, Trash2 } from '@lucide/vue'
import type { StorageGame } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { ListItem } from '@/design-system/components/list'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import type { GameAction } from './storage'

const props = defineProps<{
  game: StorageGame
  action: GameAction
  busy: boolean
  /** This game's folder is being opened: its button turns. */
  opening?: boolean
  /** «Togli dal telefono», or «… da questo computer» off the phone. */
  removeLabel: string
}>()
const emit = defineEmits<{ remove: []; openFolder: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

const entry = computed(() => library.games.find(g => g.id === props.game.id))
const cover = computed(() => {
  const g = entry.value
  return {
    color: g?.colour ?? '',
    src: g?.cover === 'user' ? (g.coverUrl ?? undefined) : undefined,
    icon: g?.cover === 'icon' ? (g.coverUrl ?? undefined) : undefined,
  }
})
const where = computed(() => {
  const l = props.game.location
  if (props.action === 'remove') return t('storage.page.onDrive')
  if (l.kind === 'app') return null
  return l.name
    ? t('storage.page.inFolder', { folder: streamer.folder(l.name) })
    : t('storage.page.inYourFolder')
})
const consoleName = computed(() => t(`consoleShort.${props.game.console}`))
const sub = computed(() =>
  where.value
    ? t('storage.page.gameLine', { console: consoleName.value, where: where.value })
    : consoleName.value,
)
const named = (action: string) => t('storage.page.named', { action, title: props.game.title })
</script>

<template>
  <ListItem as="div" :title="game.title" :sub data-storage-game>
    <template #lead>
      <GameCover
        :title="game.title"
        :color="cover.color"
        :src="cover.src"
        :icon="cover.icon"
        :size="CoverSize.Thumb"
        aria-hidden="true"
      />
    </template>
    <template #trail>
      <span class="grid grid-cols-(--d-storage-trail) items-center justify-items-end gap-4">
        <span class="whitespace-nowrap tabular-nums">{{ sizeLabel(game.size) }}</span>
        <Button
          v-if="action === 'remove'"
          :emphasis="ButtonEmphasis.Low"
          :tone="ButtonTone.Danger"
          :size="ButtonSize.Small"
          :icon="Trash2"
          :aria-label="named(removeLabel)"
          :disabled="busy"
          @click="emit('remove')"
        >
          {{ removeLabel }}
        </Button>
        <Button
          v-else-if="action === 'openFolder'"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="FolderOpen"
          :label="named(t('storage.page.openFolder'))"
          :busy="opening"
          @click="emit('openFolder')"
        />
      </span>
    </template>
  </ListItem>
</template>
