<script setup lang="ts">
// G05 «Aperto su un altro dispositivo» (frames r04-g05-gioco-in-uso-altrove-d / -p; Trello #31,
// #195): the game is open on another device since N minutes. A Dialog: «Gioca comunque» (the High,
// the first focus) opens it here now (or plays on, when it already runs: opened without the check);
// «Annulla» (Low; B and the × too) does not (or closes it). Before the open a third action, «Aspetta»
// (Medium, not in the frames: kept, #195), waits in the starting scene until that device closed it
// and its saves arrived, then opens it. Outside the game Esc is «Annulla» too; in game Esc keeps
// its meaning (the quick menu).
//
// The other device closed it without its saves on Drive (#195, `notUploaded`, no frame): a Warning
// «Su Drive ci sono salvataggi più vecchi», when it closed it and what brings them, «Annulla» or
// «Gioca comunque».
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Hourglass, Play } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import { saveWhenLabel } from '@/i18n/labels'
import { minutesSince } from './cloud'
import type { InUseAnswer, InUseAsk } from './cloudState'

const props = defineProps<{ ask: InUseAsk }>()
const emit = defineEmits<{ answer: [answer: InUseAnswer] }>()
const { t } = useI18n()

const notUploaded = computed(() => props.ask.kind === 'notUploaded')
const minutes = computed(() => minutesSince(props.ask.at))
/** «Aspetta» only before the open: a game already running here is not waited for. */
const canWait = computed(() => !notUploaded.value && !props.ask.opened)
const title = computed(() =>
  notUploaded.value
    ? t('cloud.inUse.olderTitle')
    : t('cloud.inUse.title', { title: props.ask.title, device: props.ask.device }),
)
const text = computed(() =>
  notUploaded.value
    ? t('cloud.inUse.olderText', { device: props.ask.device, when: saveWhenLabel(props.ask.at) })
    : t('cloud.inUse.text', { n: minutes.value }, minutes.value),
)

// One answer only: B and the × both cancel.
let answered = false
function answer(a: InUseAnswer) {
  if (answered) return
  answered = true
  emit('answer', a)
}

const actions = computed<DialogAction[]>(() => [
  { label: t('cloud.inUse.cancel'), emphasis: ButtonEmphasis.Low, run: () => answer('cancel') },
  ...(canWait.value
    ? [
        {
          label: t('cloud.inUse.wait'),
          icon: Hourglass,
          emphasis: ButtonEmphasis.Medium,
          run: () => answer('wait'),
        },
      ]
    : []),
  {
    label: t('cloud.inUse.play'),
    icon: Play,
    emphasis: ButtonEmphasis.High,
    run: () => answer('play'),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title
    :text
    :tone="notUploaded ? DialogTone.Warning : DialogTone.Neutral"
    :actions
    :keep-on-escape="ask.opened"
    @update:open="open => !open && answer('cancel')"
  />
</template>
