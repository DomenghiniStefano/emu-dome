<script setup lang="ts">
// «Rinomina» (#192), from a library cover's «…»: the name shown everywhere, filled in with the
// current one. «Salva» sends it (`library.setName`: blank goes back to the ROM's title),
// «Ripristina il nome originale» (under the field, only when the user renamed it: a Dialog has two
// actions at most) goes back to the ROM's title, «Annulla» (B, Esc, the ×, the scrim) keeps it.
// The new name arrives as `library://changed`. The game details rename in their «File» tab.
// Controller / keyboard: the Dialog's nav scope, the name field focused first, Enter saves.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Pencil, RotateCcw } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog } from '@/design-system/components/dialog'
import { Field } from '@/design-system/components/field'
import { Input } from '@/design-system/components/input'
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
const save = () => void send(nameToSend(text.value, props.game))
const reset = () => void send('')

const open = computed({
  get: () => true,
  set: (v: boolean) => v || emit('close'),
})
const actions = computed(() => [
  {
    label: t('library.rename.cancel'),
    emphasis: ButtonEmphasis.Low,
    disabled: busy.value,
    run: () => emit('close'),
  },
  {
    label: t('library.rename.save'),
    icon: Pencil,
    emphasis: ButtonEmphasis.High,
    busy: busy.value,
    run: save,
  },
])
</script>

<template>
  <Dialog v-model:open="open" :title="t('library.rename.title')" :actions="actions">
    <div class="flex flex-col items-start gap-3">
      <Field v-slot="{ id }" class="self-stretch" :label="t('library.rename.name')">
        <Input
          :id="id"
          v-model="text"
          :placeholder="game.romTitle"
          :disabled="busy"
          data-nav-initial
          @keydown.enter="save"
        />
      </Field>
      <Button
        v-if="game.renamed"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="RotateCcw"
        :disabled="busy"
        @click="reset"
      >
        {{ t('library.rename.reset') }}
      </Button>
    </div>
  </Dialog>
</template>
