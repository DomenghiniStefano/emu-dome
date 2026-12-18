<script setup lang="ts">
// The items of a CoverTile's Menu «…» (Kit «Menu», r02 L01 «Menu «…» di una copertina»): the game's
// actions that have a backend today (#59 item 2, #192): «Rinomina…», favourite, hide, and «Separa
// dal gruppo» on a game in a family of versions or «Ripristina il raggruppamento automatico» on one
// the user separated (coverMenu.ts `groupAction`). The Menu closes itself, then the item acts.
import { computed } from 'vue'
import { Eye, EyeOff, Group, Pencil, Star, StarOff, Ungroup } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { MenuItem } from '@/design-system/components/menu'
import { groupAction } from '@/components/cover/coverMenu'
import type { LibraryGame } from '@/emu'
import { libraryFamilies } from '@/lib/library'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  flags: [{ favourite?: boolean; hidden?: boolean }]
  rename: []
  separated: [boolean]
}>()
const { t } = useI18n()

const group = computed(() =>
  groupAction(props.game, libraryFamilies.value.byGame.has(props.game.id)),
)
</script>

<template>
  <MenuItem :icon="Pencil" @select="emit('rename')">{{ t('library.menu.rename') }}</MenuItem>
  <MenuItem
    :icon="game.favourite ? StarOff : Star"
    @select="emit('flags', { favourite: !game.favourite })"
    >{{ t(game.favourite ? 'library.menu.unfavourite' : 'library.menu.favourite') }}</MenuItem
  >
  <MenuItem :icon="game.hidden ? Eye : EyeOff" @select="emit('flags', { hidden: !game.hidden })">{{
    t(game.hidden ? 'library.menu.unhide' : 'library.menu.hide')
  }}</MenuItem>
  <MenuItem
    v-if="group"
    :icon="group === 'separate' ? Ungroup : Group"
    @select="emit('separated', group === 'separate')"
    >{{ t(group === 'separate' ? 'library.menu.separate' : 'library.menu.regroup') }}</MenuItem
  >
</template>
