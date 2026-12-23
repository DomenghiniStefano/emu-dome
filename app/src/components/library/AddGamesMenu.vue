<script setup lang="ts">
// «Aggiungi giochi» (r02 L01): in the Library's head on the desktop and in TV (a Medium Small with
// its words), in the phone's top bar (`bar`: a Low icon, the words its name). It opens a Menu of
// the two ways games come in: a folder (its games found and followed) or files picked one by one
// (where Android refuses a folder, Download, its files can still be picked). While a picker is
// open the button is busy and a second press does nothing.
import { FilePlus, FolderPlus, Plus } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Menu, MenuItem } from '@/design-system/components/menu'
import { useAddGames } from '@/composables/useAddGames'

defineProps<{ bar?: boolean }>()
const { t } = useI18n()
const { busy, addFolder, addFiles } = useAddGames()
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
    <MenuItem :icon="FolderPlus" @select="addFolder">{{ t('library.chooseFolder') }}</MenuItem>
    <MenuItem :icon="FilePlus" @select="addFiles">{{ t('library.chooseFiles') }}</MenuItem>
  </Menu>
</template>
