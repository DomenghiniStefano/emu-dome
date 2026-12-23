<script setup lang="ts">
// «Salvataggi» on the toolbar (#245), the body of its Popover: the quick menu's slots row
// (QuickSlots: the first five slots, Carica and Salva for the chosen one) and, after a save made
// here, the quick menu's line «Salvato nello slot N» with its «Annulla» (QuickMenuStatus). The slots
// are the quick menu's own (useQuickSlots): a pick chooses, Carica loads it and the panel closes,
// Salva writes it and the line says so. «Altri slot e salvataggi» is the Popover's foot.
import { computed, nextTick, onMounted, ref } from 'vue'
import { Undo2 } from '@lucide/vue'
import { emu, type GameInfo } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { useErrorSink } from '@/composables/useToasts'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { QuickMenuStatus } from '@/design-system/components/quick-menu'
import { slotCount } from '@/components/details/gameSaves'
import { flow } from '@/components/game/gameFlow'
import QuickSlots from '@/components/quick-menu/QuickSlots.vue'
import { mainSlotCount } from '@/components/quick-menu/slots'
import { useQuickSlots } from '@/components/quick-menu/useQuickSlots'
import { FocusMark } from '@/components/quick-menu/view'

const props = defineProps<{ game: GameInfo; currentSlot: number }>()
const emit = defineEmits<{ save: [slot: number]; load: [slot: number] }>()
const { t } = useI18n()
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
  // The panel opened before its slots were known, so the Popover put the focus on its first
  // control: once they are drawn the chosen slot takes it (as in the quick menu), unless the user
  // moved it meanwhile.
  const start = document.activeElement
  await load()
  await nextTick()
  if (document.activeElement !== start || !(start instanceof HTMLElement)) return
  start
    .closest('[data-slot="ed-popover"]')
    ?.querySelector<HTMLElement>(`[${FocusMark.ChosenSlot}]`)
    ?.focus()
})
</script>

<template>
  <QuickSlots
    :slots="shown"
    :chosen="chosen"
    :chosen-empty="chosenEmpty"
    :auto-chosen="autoChosen"
    :load-block="game.stateLoadBlock"
    :saving="saving"
    :loading="flow.menuAction === 'load'"
    @pick="pick"
    @load="loadChosen"
    @save="save()"
  />
  <!-- Always mounted (a live region heard when its words arrive); empty until a save. -->
  <QuickMenuStatus :text="savedSlot === null ? undefined : t('qm.saved', { slot: savedSlot })">
    <Button
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="Undo2"
      :busy="undoing"
      @click="undoSave"
      >{{ t('qm.undoSave') }}</Button
    >
  </QuickMenuStatus>
</template>
