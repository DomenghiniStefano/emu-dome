<script setup lang="ts">
// G02 (frames r04-g02-avvio-fallito-d / -p, with the E10 state): the game could not start, and why.
// A Danger Dialog: when the failure is about a file or a folder (Trello #128) its name leads in
// bold, then the reason, then where it is on a muted line (the Kit's `ed-path`): at most two lines,
// broken anywhere (an Android URI or a deep path has no spaces), the whole of it in the tooltip.
// «Ho capito» (the High) is the only action; B and the × close it too. Esc does not (the game
// flow's dialogs keep it: in game it opens the quick menu).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Check } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'
import { DIALOG_FILE, DIALOG_PATH, DIALOG_TEXT } from '@/design-system/components/dialog/variants'

defineProps<{ title: string; reason: string; file: string | null; path: string | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

// One answer only: B and the × both close it.
let closed = false
function close() {
  if (closed) return
  closed = true
  emit('close')
}
const actions = computed(() => [
  { label: t('flow.gotIt'), icon: Check, emphasis: ButtonEmphasis.High, run: close },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.startFailed', { title })"
    :tone="DialogTone.Danger"
    :actions
    keep-on-escape
    @update:open="open => !open && close()"
  >
    <template #texts>
      <p v-if="file" :class="DIALOG_FILE">
        <strong>{{ streamer.path(file) }}</strong>
      </p>
      <p :class="DIALOG_TEXT">{{ reason }}</p>
      <!-- Streamer mode: the file's name above is all that shows of where it is. -->
      <p v-if="path && !streamer.on.value" :class="DIALOG_PATH" :title="path">{{ path }}</p>
    </template>
  </Dialog>
</template>
