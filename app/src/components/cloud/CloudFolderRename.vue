<script setup lang="ts">
// «Rinomina la cartella» (docs/decisions.md, «EmuDome's folder on Drive»): the folder's name on
// Google Drive, filled in with the current one; «Rinomina» (High, Enter) sends it (not while
// empty) and turns meanwhile, «Annulla» (B, Esc, the ×) keeps it.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Pencil } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { Field } from '@/design-system/components/field'
import { Input } from '@/design-system/components/input'
import { nameReady } from './cloudFolder'

const props = defineProps<{ name: string; busy: boolean }>()
const emit = defineEmits<{ rename: [string]; cancel: [] }>()
const { t } = useI18n()
const text = ref(props.name)
const open = ref(true)

function send() {
  if (!props.busy && nameReady(text.value)) emit('rename', text.value)
}

const actions = computed<DialogAction[]>(() => [
  {
    label: t('cloud.folder.cancel'),
    emphasis: ButtonEmphasis.Low,
    disabled: props.busy,
    // Closed first, so the focus goes back to «Rinomina»; `closed` then tells the row.
    run: () => (open.value = false),
  },
  {
    label: t('cloud.folder.renameDo'),
    icon: Pencil,
    emphasis: ButtonEmphasis.High,
    busy: props.busy,
    disabled: !props.busy && !nameReady(text.value),
    run: send,
  },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('cloud.folder.renameTitle')"
    :actions="actions"
    :locked="busy"
    @closed="emit('cancel')"
  >
    <Field v-slot="{ id }" :label="t('cloud.folder.name')">
      <Input :id="id" v-model="text" :disabled="busy" data-nav-initial @keydown.enter="send" />
    </Field>
  </Dialog>
</template>
