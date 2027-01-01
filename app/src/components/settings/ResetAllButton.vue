<script setup lang="ts">
// Settings' «Ripristina tutte» (on the levels bar, SettingsScope): every value of the level edited
// removed, on every page, after a confirmation that says what goes back to what. A change is saved
// at once, so this and each row's «Ripristina» are the way back; shown only while the level has a
// value of its own (settingsPage's `anyStoredAt`). `confirm` is sent once the Dialog has closed and
// given the focus back, so the screen can move it on before this button goes.
import { computed, ref } from 'vue'
import { Undo2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'

const props = defineProps<{
  /** What the confirmation says goes back (the level edited, named). */
  text: string
}>()
const emit = defineEmits<{ confirm: [] }>()
const { t } = useI18n()

const asking = ref(false)
let confirmed = false
function closed() {
  if (!confirmed) return
  confirmed = false
  emit('confirm')
}
const actions = computed(() => [
  {
    label: t('settingsUi.resetAll.cancel'),
    emphasis: ButtonEmphasis.Medium,
    run: () => (asking.value = false),
  },
  {
    label: t('settingsUi.resetAll.button'),
    icon: Undo2,
    emphasis: ButtonEmphasis.High,
    tone: ButtonTone.Danger,
    loses: true,
    run: () => {
      confirmed = true
      asking.value = false
    },
  },
])
</script>

<template>
  <Button
    :emphasis="ButtonEmphasis.Low"
    :size="ButtonSize.Small"
    :icon="Undo2"
    @click="asking = true"
    >{{ t('settingsUi.resetAll.button') }}</Button
  >
  <Dialog
    v-model:open="asking"
    :title="t('settingsUi.resetAll.title')"
    :text="props.text"
    :tone="DialogTone.Danger"
    :icon="false"
    :actions="actions"
    @closed="closed"
  />
</template>
