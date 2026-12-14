<script setup lang="ts">
// «Rinomina la cartella» (docs/decisions.md, «EmuDome's folder on Drive»): the folder's name on
// Google Drive, filled in with the current one; «Rinomina» sends it (not while empty), «Annulla»
// (B, Esc) keeps it.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Pencil } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { nameReady } from './cloudFolder'

const props = defineProps<{ name: string; busy: boolean }>()
const emit = defineEmits<{ rename: [string]; cancel: [] }>()
const { t } = useI18n()
const text = ref(props.name)

function send() {
  if (!props.busy && nameReady(text.value)) emit('rename', text.value)
}
</script>

<template>
  <FlowDialog :title="t('cloud.folder.renameTitle')" escape-closes @back="emit('cancel')">
    <Input
      v-model="text"
      :variant="InputVariant.Block"
      :aria-label="t('cloud.folder.name')"
      :placeholder="t('cloud.folder.name')"
      :disabled="busy"
      data-nav-initial
      @keydown.enter="send"
    />
    <template #actions>
      <Button :size="ButtonSize.Medium" :disabled="busy" @click="emit('cancel')">
        {{ t('cloud.folder.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Pencil"
        :loading="busy"
        :disabled="!busy && !nameReady(text)"
        @click="send"
      >
        {{ t('cloud.folder.renameDo') }}
      </Button>
    </template>
  </FlowDialog>
</template>
