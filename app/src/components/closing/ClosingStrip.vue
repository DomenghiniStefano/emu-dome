<script setup lang="ts">
// The app closing with a game open (#86; frame r04-g14-chiusura-con-un-gioco-aperto-d): a
// Snackbar over the game, an outcome in progress (the turning wheel) «Salvataggio in corso · non
// spegnere» while the game's saves are written, then «Salvato». Only the look: ClosingOverlay.vue
// places it where the Snackbars over the game go.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Snackbar, SnackbarHostForm } from '@/design-system/components/snackbar'

const props = defineProps<{ saved: boolean }>()
const { t } = useI18n()
const text = computed(() =>
  props.saved ? t('closing.saved') : `${t('closing.saving')} ${t('closing.savingHint')}`,
)
</script>

<template>
  <Snackbar :text :busy="!saved" :form="SnackbarHostForm.Game" />
</template>
