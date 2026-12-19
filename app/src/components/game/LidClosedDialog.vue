<script setup lang="ts">
// G15 «Coperchio chiuso» (frames r05-g15-coperchio-chiuso-d / -p): a DS or 3DS game with its lid
// closed (L3 + Select, the quick menu, the keyboard: #394) behaves as a closed console. A locked
// Dialog over the game says so: no ×, B or Esc closes it (Esc opens the quick menu, which hides
// it); «Apri il coperchio» (the High, the first focus) opens the lid, and the screens' status
// takes the dialog away at once (useScreenStatus flips the lid before Rust answers). While it is
// shown it is an overlay (`overlay`: the game paused, the controller and the keys with the
// interface, as the toolbar's panels), so A / Enter reach its button and no game key does.
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { Laptop } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'

const emit = defineEmits<{ open: []; overlay: [open: boolean] }>()
const { t } = useI18n()
onMounted(() => emit('overlay', true))
onBeforeUnmount(() => emit('overlay', false))

const actions = computed<DialogAction[]>(() => [
  {
    label: t('flow.lid.open'),
    icon: Laptop,
    emphasis: ButtonEmphasis.High,
    run: () => emit('open'),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.lid.title')"
    :text="t('flow.lid.text')"
    locked
    over-game
    :actions="actions"
  />
</template>
