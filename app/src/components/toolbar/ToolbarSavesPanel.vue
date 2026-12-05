<script setup lang="ts">
// «Salvataggi» on the toolbar (#245): the quick menu's slots row (QuickSaves, with its slots, Carica,
// Salva and «Salvato nello slot N · Annulla»), over the game, in a popover. The slots are the quick
// menu's own (useQuickSlots): a pick chooses, Carica loads it and the panel closes, Salva writes it
// and the line says so. «Altri slot e salvataggi» opens the quick menu.
import { computed, onMounted, ref } from 'vue'
import { emu, type GameInfo } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { slotCount } from '@/components/details/gameSaves'
import { flow } from '@/components/game/gameFlow'
import QuickSaves from '@/components/quick-menu/QuickSaves.vue'
import { mainSlotCount } from '@/components/quick-menu/slots'
import { useQuickSlots } from '@/components/quick-menu/useQuickSlots'

const props = defineProps<{ game: GameInfo; currentSlot: number }>()
const emit = defineEmits<{ save: [slot: number]; load: [slot: number]; more: [] }>()
const failWith = useErrorSink()

const count = ref(slotCount(undefined))
const {
  slots,
  chosen,
  chosenEmpty,
  autoChosen,
  savedSlot,
  saving,
  undoing,
  load,
  pick,
  save,
  loadChosen,
  undoSave,
} = useQuickSlots({
  count: () => count.value,
  initial: props.currentSlot,
  onSave: slot => emit('save', slot),
  onLoad: slot => emit('load', slot),
  onError: failWith,
})
const shown = computed(() => slots.value.slice(0, mainSlotCount(false)))

onMounted(async () => {
  try {
    const rows = await emu.settings.page('saves', { level: 'session' })
    count.value = slotCount(rows.find(r => r.key === 'saves.slots')?.value)
  } catch (e) {
    failWith(e)
  }
  await load()
})
</script>

<template>
  <QuickSaves
    :slots="shown"
    :chosen="chosen"
    :chosen-empty="chosenEmpty"
    :auto-chosen="autoChosen"
    :saved-slot="savedSlot"
    :load-block="game.stateLoadBlock"
    :saving="saving"
    :loading="flow.menuAction === 'load'"
    :undoing="undoing"
    @pick="pick"
    @more="emit('more')"
    @load="loadChosen"
    @save="save()"
    @undo-save="undoSave"
  />
</template>
