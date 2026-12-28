<script setup lang="ts">
// «Aggiungi giochi» (package SCHERMATE.md 02 «L01 · Aggiungi giochi», a02-024 / 025 / 026): in the
// Library's head on the desktop and in TV (a Medium Small, «Aggiungi giochi…»), in the phone's top
// bar (`bar`: a Low icon, «Aggiungi giochi» its name). It opens a Menu (the phone's sheet, the
// desktop's panel under the button, lit while open: the Menu's own forms) of the two ways games
// come in: a folder (its games found and followed) or files picked one by one (where Android
// refuses a folder, Download, its files can still be picked); then «Cerca di nuovo i giochi» (the
// scan scene or Banner shows it running, a Snackbar what it added) and, after a separator,
// «Gestisci cartelle» with «Impostazioni ↗» (`ed-menu__jump`): the page «Cartelle dei giochi» in
// Settings › Libreria (#471), through the shell's route. While a picker is open the button is busy
// and a second press does nothing.
import { FilePlus, FolderCog, FolderPlus, Plus, RefreshCw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Menu, MenuItem, MenuSeparator } from '@/design-system/components/menu'
import { useAddGames } from '@/composables/useAddGames'
import { useRescan } from '@/composables/useRescan'
import { useShellJump } from '@/components/shell/useShellJump'

defineProps<{ bar?: boolean }>()
const { t } = useI18n()
const { busy, addFolder, addFiles } = useAddGames()
const { rescan } = useRescan()
const jump = useShellJump()
</script>

<template>
  <Menu :label="t('library.addGames')" :title="t('library.addGames')">
    <template #trigger>
      <!-- no-action: the Menu's trigger, which opens it -->
      <Button
        v-if="bar"
        :emphasis="ButtonEmphasis.Low"
        :icon="Plus"
        :label="t('library.addGames')"
        :busy="busy !== null"
      />
      <!-- no-action: the Menu's trigger, which opens it -->
      <Button v-else :size="ButtonSize.Small" :icon="Plus" :busy="busy !== null">{{
        t('library.addGamesMenu')
      }}</Button>
    </template>
    <MenuItem :icon="FolderPlus" @select="addFolder">{{ t('library.folders.add') }}</MenuItem>
    <MenuItem :icon="FilePlus" @select="addFiles">{{ t('library.folders.addFiles') }}</MenuItem>
    <MenuItem :icon="RefreshCw" @select="rescan">{{ t('library.folders.rescan') }}</MenuItem>
    <MenuSeparator />
    <MenuItem
      :icon="FolderCog"
      :jump="t('shell.settings')"
      :disabled="!jump"
      @select="jump?.('manageFolders')"
      >{{ t('library.folders.manage') }}</MenuItem
    >
  </Menu>
</template>
