<script setup lang="ts">
// One game of «Giochi su Google Drive» (#190; a10-101, a10-102): its small cover (dimmed when the
// file is only on Drive), title, «Console · size», where its file is as a Badge («Sincronizzato»,
// «Solo su questo telefono / computer», «Solo su Google Drive», «Due versioni»; in the trail,
// under the line on the phone), and its action as a Low icon button named with the game: «Carica su
// Google Drive» (only here), «Scarica su questo telefono / computer» (only on Drive), else «Altre
// azioni» (a Menu: «Scegli la versione» while its saves have two, «Rimuovi da Google Drive»). While its game file moves, a bar under the line shows how far and «Annulla» stops it
// (nothing left half copied); both follow the file's own progress (`cloud.transfers`). Until the
// file starts moving, and for «Rimuovi da Google Drive», the pressed button turns. A game only on Drive
// names, after its size, the other devices that have it.
import { computed, ref, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CloudDownload, CloudUpload, Ellipsis, Split, Trash2, X } from '@lucide/vue'
import type { CloudGame } from '@/emu'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { ListItem } from '@/design-system/components/list'
import { Menu, MenuItem } from '@/design-system/components/menu'
import { Progress } from '@/design-system/components/progress'
import { coverOf } from '@/components/cover/coverOf'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { sizeLabel } from '@/i18n/labels'
import { library } from '@/lib/library'
import type { GameAction } from './cloud'
import { gamePlace, rowAction, rowMenu, type GamePlace } from './cloudGames'
import { gameTransfer } from './useGameFileActions'
import { BADGE_BELOW, BADGE_TRAIL } from './variants'

const props = defineProps<{
  game: CloudGame
  busy: boolean
  choosing: boolean
  /** Its control takes the page's first focus. */
  first?: boolean
}>()
const emit = defineEmits<{ act: [GameAction]; cancel: []; choose: [] }>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
/** Small on the desktop; the phone's and the TV's are the Medium size (frames p, t). */
const size = computed(() =>
  touchDensity.value || uiMode.tv ? ButtonSize.Medium : ButtonSize.Small,
)

const cover = computed(() => {
  const own = library.games.find(g => g.id === props.game.id)
  return own ? coverOf(own) : { title: props.game.title, color: '' }
})
/** «Console · size»; a game only on Drive says which devices have it (the old list's note, not
 * in the frames). */
const sub = computed(() => {
  const line = { console: t(`console.${props.game.console}`), size: sizeLabel(props.game.size) }
  return !props.game.here && props.game.devices.length
    ? t('cloud.games.lineFrom', { ...line, devices: props.game.devices.join(', ') })
    : t('cloud.games.line', line)
})

const place = computed(() => gamePlace(props.game))
const BADGE: Record<GamePlace, { tone: BadgeTone; key: `cloud.games.place.${GamePlace}` }> = {
  conflict: { tone: BadgeTone.Warning, key: 'cloud.games.place.conflict' },
  both: { tone: BadgeTone.Success, key: 'cloud.games.place.both' },
  here: { tone: BadgeTone.Neutral, key: 'cloud.games.place.here' },
  drive: { tone: BadgeTone.Neutral, key: 'cloud.games.place.drive' },
}
const badge = computed(() => BADGE[place.value])
/** «Questo telefono» / «questo computer» in the badge and the download's name. */
const here = computed(() =>
  t(touchDensity.value && !uiMode.tv ? 'cloud.here.phone' : 'cloud.here.desk'),
)
const actionWords = computed(() =>
  action.value === 'upload'
    ? t('cloud.games.uploadTo')
    : t('cloud.games.downloadHere', { here: here.value }),
)

const ACTION_ICON: Record<'upload' | 'download', Component> = {
  upload: CloudUpload,
  download: CloudDownload,
}
/** The row's own button: up or down; «Rimuovi da Google Drive» is in the menu. */
const action = computed(() => {
  const a = rowAction(props.game)
  return a === 'upload' || a === 'download' ? a : null
})
const menuItems = computed(() => rowMenu(props.game))
const menu = ref(false)
const named = (words: string) => t('cloud.games.named', { action: words, title: props.game.title })

/** Its game file going up or down, null when none is. */
const transfer = computed(() => gameTransfer(props.game.id))
/** Its action runs and no file shows it yet. */
const turning = computed(() => (props.busy && transfer.value === null) || props.choosing)
</script>

<template>
  <ListItem as="div" :title="game.title" :sub>
    <template #lead>
      <GameCover v-bind="cover" :size="CoverSize.Thumb" :missing="!game.here" aria-hidden="true" />
    </template>
    <template #below>
      <span :class="BADGE_BELOW"
        ><Badge :tone="badge.tone">{{ t(badge.key, { here }) }}</Badge></span
      >
      <Progress v-if="transfer" :label="game.title" :value="transfer.share" />
    </template>
    <template #trail>
      <Badge :tone="badge.tone" :class="BADGE_TRAIL">{{ t(badge.key, { here }) }}</Badge>
      <!-- One button for the action and its «Annulla»: replaced, it would drop the focus. -->
      <Button
        v-if="transfer?.stoppable || action"
        :emphasis="ButtonEmphasis.Low"
        :size
        :icon="transfer?.stoppable || !action ? X : ACTION_ICON[action]"
        :label="transfer?.stoppable ? undefined : named(actionWords)"
        v-bind="transfer?.stoppable ? { 'aria-label': named(t('cloud.transfer.cancel')) } : {}"
        :busy="!transfer?.stoppable && turning"
        :data-nav-initial="first ? '' : undefined"
        @click="transfer?.stoppable ? emit('cancel') : action && emit('act', action)"
        >{{ t('cloud.transfer.cancel') }}</Button
      >
      <Menu
        v-else-if="menuItems.length"
        v-model:open="menu"
        :label="named(t('cloud.games.more'))"
        :title="game.title"
        :meta="sub"
      >
        <template #trigger>
          <!-- no-action: the Menu's trigger, it opens the Menu on its click -->
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size
            :icon="Ellipsis"
            :label="named(t('cloud.games.more'))"
            :busy="turning"
            :data-nav-initial="first ? '' : undefined"
          />
        </template>
        <MenuItem v-if="menuItems.includes('choose')" :icon="Split" @select="emit('choose')">{{
          t('cloud.banner.choose')
        }}</MenuItem>
        <MenuItem
          v-if="menuItems.includes('remove')"
          :icon="Trash2"
          @select="emit('act', 'remove')"
          >{{ t('cloud.games.remove') }}</MenuItem
        >
      </Menu>
    </template>
  </ListItem>
</template>
