<script setup lang="ts">
// G10: the controller shortcuts, read-only (they are edited in Controls, C03). No frame draws it:
// ListItems with the combination as their value, each a focus stop so the controller scrolls the
// list.
import type { ComboRow, Pos } from '@/emu'
import { ListItem } from '@/design-system/components/list'
import { comboText, hotkeyName } from '@/lib/controls'
import MenuList from './MenuList.vue'
import { FocusMark } from './view'

defineProps<{ combos: ComboRow[]; modifier: Pos }>()

const initial = { [FocusMark.SubInitial]: '' }
</script>

<template>
  <MenuList>
    <ListItem
      v-for="(r, i) in combos"
      :key="r.hotkey"
      v-bind="i === 0 ? initial : {}"
      as="div"
      tabindex="0"
      :title="hotkeyName(r.hotkey)"
      :value="comboText('generic', modifier, r.pos)"
    />
  </MenuList>
</template>
