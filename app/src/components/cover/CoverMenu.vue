<script setup lang="ts">
// «…» of a game (board L01 «Altre azioni» on a cover, #59 item 2; L04 in the game details): the
// game's actions that have a backend today, those listed in `items`. «Scegli la copertina…»
// opens L12 and is offered from the game details only (design, #40); favourite and hide go
// through `library.setFlags`. «Rinomina…» asks the parent for its dialog (GameRenameDialog);
// `group` (#192) offers «Separa dal gruppo» on a game in a family of versions and «Ripristina il
// raggruppamento automatico» on a game the user separated (neither on any other game);
// `settings` / `remap` (#120, the game details) ask the parent for Settings or C02 at «Solo questo
// gioco».
// On the DropdownMenu primitive, hanging from the parent's «…» button (`anchor`); open while
// mounted (the parent shows it with `v-if`, so a grid of covers holds no closed menus), closed by
// the parent on `close` or after an action (each action's own closing, not Reka's, so the focus
// goes where the parent puts it).
// Controller / keyboard: the menu's own nav scope while open, the first item focused; B / Esc / a
// click outside close it.
import { useI18n } from '@/i18n/typed'
import { computed } from 'vue'
import {
  EyeOff,
  Eye,
  Gamepad2,
  Group,
  ImageIcon,
  Pencil,
  SlidersHorizontal,
  Star,
  StarOff,
  Ungroup,
} from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/design-system-legacy/components/dropdown-menu'
import type { LibraryGame } from '@/emu'
import { libraryFamilies } from '@/lib/library'
import { type CoverMenuItem, groupAction } from './coverMenu'

const props = defineProps<{
  game: LibraryGame
  items: CoverMenuItem[]
  /** The «…» button the menu hangs from. */
  anchor: HTMLElement | null
}>()
const emit = defineEmits<{
  cover: []
  flags: [{ favourite?: boolean; hidden?: boolean }]
  /** «Rinomina…»: the parent opens GameRenameDialog. */
  rename: []
  /** «Separa dal gruppo» (true) / «Ripristina il raggruppamento automatico» (false). */
  separated: [boolean]
  /** «Impostazioni solo per questo gioco». */
  settings: []
  /** «Rimappa i pulsanti per questo gioco». */
  remap: []
  close: []
}>()

const { t } = useI18n()

const group = computed(() =>
  props.items.includes('group')
    ? groupAction(props.game, libraryFamilies.value.byGame.has(props.game.id))
    : null,
)
</script>

<template>
  <DropdownMenu :open="true" @update:open="o => o || emit('close')">
    <DropdownMenuContent
      :anchor="anchor"
      :aria-label="t('library.moreFor', { title: props.game.title })"
    >
      <DropdownMenuItem v-if="props.items.includes('cover')" @select.prevent="emit('cover')">
        <Button
          :variant="ButtonVariant.Menu"
          :size="ButtonSize.MenuItem"
          :icon="ImageIcon"
          data-nav-initial
        >
          {{ t('library.menu.cover') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem v-if="props.items.includes('rename')" @select.prevent="emit('rename')">
        <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="Pencil">
          {{ t('library.menu.rename') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem v-if="props.items.includes('settings')" @select.prevent="emit('settings')">
        <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="SlidersHorizontal">
          {{ t('library.menu.gameSettings') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem v-if="props.items.includes('remap')" @select.prevent="emit('remap')">
        <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="Gamepad2">
          {{ t('library.menu.remap') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="props.items.includes('favourite')"
        @select.prevent="emit('flags', { favourite: !props.game.favourite })"
      >
        <Button
          :variant="ButtonVariant.Menu"
          :size="ButtonSize.MenuItem"
          :icon="props.game.favourite ? StarOff : Star"
        >
          {{ t(props.game.favourite ? 'library.menu.unfavourite' : 'library.menu.favourite') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="props.items.includes('hide')"
        @select.prevent="emit('flags', { hidden: !props.game.hidden })"
      >
        <Button
          :variant="ButtonVariant.Menu"
          :size="ButtonSize.MenuItem"
          :icon="props.game.hidden ? Eye : EyeOff"
        >
          {{ t(props.game.hidden ? 'library.menu.unhide' : 'library.menu.hide') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem v-if="group" @select.prevent="emit('separated', group === 'separate')">
        <Button
          :variant="ButtonVariant.Menu"
          :size="ButtonSize.MenuItem"
          :icon="group === 'separate' ? Ungroup : Group"
        >
          {{ t(group === 'separate' ? 'library.menu.separate' : 'library.menu.regroup') }}
        </Button>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
