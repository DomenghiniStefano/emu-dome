<script setup lang="ts">
// The items of the details' Menu «…» (r03 L04 «Menu «…» dei dettagli»: «Scegli la copertina…»,
// «Nascondi dalla libreria»), plus «Separa dal gruppo» on a game in a family of versions or
// «Ripristina il raggruppamento automatico» on one the user separated (#192, coverMenu.ts
// `groupAction`; the frame does not draw it). The name, the settings and the remapping moved into
// the tabs («File» › «Nome mostrato», «Impostazioni»). The Menu closes itself, then the item acts.
import { computed } from 'vue'
import { Eye, EyeOff, Group, ImageIcon, Ungroup } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { MenuItem } from '@/design-system/components/menu'
import type { LibraryGame } from '@/emu'
import { libraryFamilies } from '@/lib/library'
import { groupAction } from '@/components/cover/coverMenu'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** «Scegli la copertina…»: L12. */
  cover: []
  flags: [{ hidden: boolean }]
  /** «Separa dal gruppo» (true) / «Ripristina il raggruppamento automatico» (false). */
  separated: [boolean]
}>()
const { t } = useI18n()

const group = computed(() =>
  groupAction(props.game, libraryFamilies.value.byGame.has(props.game.id)),
)
</script>

<template>
  <MenuItem :icon="ImageIcon" @select="emit('cover')">{{ t('library.menu.cover') }}</MenuItem>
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
