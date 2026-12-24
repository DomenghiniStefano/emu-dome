<script setup lang="ts">
// «Aggiungi giochi» (r02 L01): in the Library's head on the desktop and in TV (a Medium Small with
// its words), in the phone's top bar (`bar`: a Low icon, the words its name). It opens a Menu of
// the two ways games come in: a folder (its games found and followed) or files picked one by one
// (where Android refuses a folder, Download, its files can still be picked); then «Cerca di nuovo i
// giochi» (the library's scan Banner shows it running, L11's Banner what it added: no toast) and
// «Gestisci cartelle», the page
// «Cartelle dei giochi» (#471). While a picker is open the button is busy and a second press does
// nothing.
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
        t('library.addGames')
      }}</Button>
    </template>
    <MenuItem :icon="FolderPlus" @select="addFolder">{{ t('library.folders.add') }}</MenuItem>
    <MenuItem :icon="FilePlus" @select="addFiles">{{ t('library.folders.addFiles') }}</MenuItem>
    <MenuItem :icon="RefreshCw" @select="rescan">{{ t('library.folders.rescan') }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="FolderCog" :disabled="!jump" @select="jump?.('manageFolders')">{{
      t('library.folders.manage')
    }}</MenuItem>
  </Menu>
</template>
