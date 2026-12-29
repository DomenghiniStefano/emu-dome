<script setup lang="ts">
// The console a layout editor opens for (Trello #111; frames r07-c06-scegli-la-console-d / -p): a
// Dialog asked when the editor's row is at «Tutti i giochi» (or at a console the editor has nothing
// for), a List of the consoles: C09 the two-screen ones, C06 every console with touch controls
// (layoutEditors.ts). The first row takes the focus; B, Esc, the × and a press outside leave
// (the Dialog's safe exit), as the old «Annulla» did.
// Ridisegno 2 · 13 (package a07-010 phone, a07-013 desktop): the phone's sheet has no handle and no
// «Annulla», the desktop's window its ×; the rows are choices inside a Dialog, so no › (DS.md «Segni
// in coda alla riga»).
import { useI18n } from '@/i18n/typed'
import { Gamepad2 } from '@lucide/vue'
import type { ConsoleId } from '@/emu'
import { Dialog } from '@/design-system/components/dialog'
import { List, ListItem } from '@/design-system/components/list'
import { EDITOR_CONSOLES, type LayoutEditor } from './layoutEditors'

defineProps<{ editor: LayoutEditor }>()
const emit = defineEmits<{ choose: [ConsoleId]; cancel: [] }>()

const { t } = useI18n()
</script>

<template>
  <Dialog
    :open="true"
    :title="t(`settingsUi.layoutEditor.${editor}.title`)"
    :text="t(`settingsUi.layoutEditor.${editor}.text`)"
    @exit="emit('cancel')"
  >
    <List>
      <ListItem
        v-for="(c, i) in EDITOR_CONSOLES[editor]"
        :key="c"
        :icon="Gamepad2"
        :title="t(`console.${c}`)"
        :data-nav-initial="i === 0 ? '' : undefined"
        @click="emit('choose', c)"
      />
    </List>
  </Dialog>
</template>
