<script setup lang="ts">
// «Giochi, dal più pesante» (r12-t01 frames): a ListItem with the game's small cover, its title,
// «<console> · <where>» under it (where: «Su Drive» for a game EmuDome downloaded that Drive has
// too, «In <cartella>» for a game of the user's folders), and at its end the size and the action:
// «Togli dal telefono» / «… da questo computer» (Low·Danger, its words: it takes something away)
// or «Apri la cartella» (Low, the icon alone, its words as name and tooltip), each named with the
// game. EmuDome never deletes a user's file. On the desktop the sizes and the actions keep one
// column each down the list (`--d-storage-trail`, the frame's 72 · 236). On the phone a game with
// «Togli dal telefono» has its size at the end of the line under its title and the button on a
// line of its own below, so the title and the size keep the row's whole width (UX item 64).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FolderOpen, Trash2 } from '@lucide/vue'
import type { StorageGame } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { ListItem, ListItemTitle } from '@/design-system/components/list'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import { coverOf } from '@/components/cover/coverOf'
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
const { touchDensity } = useDeviceLayout()

const cover = computed(() => {
  const g = library.games.find(x => x.id === props.game.id)
  return g ? coverOf(g) : { color: '' }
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
// On the phone «Togli dal telefono» keeps its words on a line of its own, the size goes under the
// title (UX item 64).
const sizeInLine = computed(() => touchDensity.value && props.action === 'remove')
const sub = computed(() => {
  const line = { console: consoleName.value, where: where.value }
  if (!line.where) return line.console
  return sizeInLine.value
    ? t('storage.page.gameLineSize', { ...line, size: sizeLabel(props.game.size) })
    : t('storage.page.gameLine', line)
})
const named = (action: string) => t('storage.page.named', { action, title: props.game.title })
/** «Togli dal telefono» / «… da questo computer»: Low·Danger with its words, named with the game. */
const removeButton = computed(() => ({
  emphasis: ButtonEmphasis.Low,
  tone: ButtonTone.Danger,
  size: ButtonSize.Small,
  icon: Trash2,
  'aria-label': named(props.removeLabel),
  disabled: props.busy,
}))
</script>

<template>
  <ListItem as="div" :title="game.title" :sub data-storage-game>
    <template #lead>
      <GameCover v-bind="cover" :title="game.title" :size="CoverSize.Thumb" aria-hidden="true" />
    </template>
    <!-- On the phone the remove button has a line of its own under the title and the size. -->
    <template v-if="sizeInLine" #below>
      <span class="mt-1 flex">
        <Button v-bind="removeButton" @click="emit('remove')">{{ removeLabel }}</Button>
      </span>
    </template>
    <template v-else #trail>
      <span class="grid grid-cols-(--d-storage-trail) items-center justify-items-end gap-4">
        <ListItemTitle class="tabular-nums">{{ sizeLabel(game.size) }}</ListItemTitle>
        <Button v-if="action === 'remove'" v-bind="removeButton" @click="emit('remove')">{{
          removeLabel
        }}</Button>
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
