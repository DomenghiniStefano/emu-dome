<script setup lang="ts">
// «Rinomina» (#192), from a game's «…» (the details' head and a library cover): the name shown
// everywhere, filled in with the current one. «Salva» sends it (`library.setName`: blank goes back
// to the ROM's title), «Ripristina il nome originale» goes back to the ROM's title (only when the
// user renamed it), «Annulla» (B, Esc) keeps it. The new name arrives as `library://changed`.
// Controller / keyboard: FlowDialog's nav scope, the name field focused first, Enter saves.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Pencil, RotateCcw } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { useErrorSink } from '@/composables/useToasts'
import { emu, type LibraryGame } from '@/emu'
import { nameToSend } from './rename'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const failWith = useErrorSink()

const text = ref(props.game.title)
const busy = ref(false)

/** Sends `name` (null: nothing changes), then closes; a failure keeps the dialog open. */
async function send(name: string | null) {
  if (busy.value) return
  if (name === null) return emit('close')
  busy.value = true
  try {
    await emu.library.setName(props.game.id, name)
    emit('close')
  } catch (e) {
    failWith(e)
  } finally {
    busy.value = false
  }
}
const save = () => send(nameToSend(text.value, props.game))
const reset = () => send('')
</script>

<template>
  <FlowDialog :title="t('library.rename.title')" escape-closes @back="emit('close')">
    <Input
      v-model="text"
      :variant="InputVariant.Block"
      type="text"
      :aria-label="t('library.rename.name')"
      :placeholder="game.romTitle"
      :disabled="busy"
      data-nav-initial
      @keydown.enter="save"
    />
    <template #actions>
      <Button
        v-if="game.renamed"
        :size="ButtonSize.Medium"
        :icon="RotateCcw"
        :disabled="busy"
        @click="reset"
      >
        {{ t('library.rename.reset') }}
      </Button>
      <Button :size="ButtonSize.Medium" :disabled="busy" @click="emit('close')">
        {{ t('library.rename.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Pencil"
        :loading="busy"
        @click="save"
      >
        {{ t('library.rename.save') }}
      </Button>
    </template>
  </FlowDialog>
</template>
