<script setup lang="ts">
// G10: the controller shortcuts, read-only (they are edited in Controls, C03). No frame draws it:
// ListItems with the combination as Kbds pressed together in their tail (Kit «Kbd»: no «+»), or
// «Nessuno», each a focus stop so the controller scrolls the list.
import type { ComboRow, Pos } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { ListItem } from '@/design-system/components/list'
import ShortcutKeys from '@/components/controls/ShortcutKeys.vue'
import { comboKeys } from '@/components/controls/testerKeys'
import { hotkeyName } from '@/lib/controls'
import MenuList from './MenuList.vue'
import { FocusMark } from './view'

defineProps<{ combos: ComboRow[]; modifier: Pos }>()
const { t } = useI18n()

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
      :value="r.pos ? undefined : t('controls.none')"
    >
      <template v-if="r.pos" #trail
        ><ShortcutKeys :keys="[comboKeys('generic', modifier, r.pos)]"
      /></template>
    </ListItem>
  </MenuList>
</template>
