<script setup lang="ts">
// G05 «Aperto su un altro dispositivo» (Trello #31, mockup section 3; #195): the game is open on
// another device since N minutes. «Aspetta» (the main action, the safe one) waits in the starting
// scene until that device closed it and its saves arrived, then opens it; «Gioca comunque» opens
// it here now (or plays on, when it already runs: opened without the check, and then there is no
// «Aspetta»); «Annulla» (or B) does not (or closes it). Three actions: on the phone one column,
// «Aspetta» on top (DialogFooterLayout.Stack). Outside the game Esc is «Annulla» too; in game Esc
// keeps its meaning (the quick menu).
//
// The other device closed it without its saves on Drive (#195, `notUploaded`): «Su Drive ci sono
// salvataggi più vecchi», when it closed it and what brings them, «Annulla» or «Gioca comunque».
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CloudOff, Hourglass, Play } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogFooterLayout, DialogTone } from '@/design-system-legacy/components/dialog'
import FlowDialog from '@/components/game/FlowDialog.vue'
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
</script>

<template>
  <FlowDialog
    :title="title"
    :tone="notUploaded ? DialogTone.Warning : DialogTone.Default"
    :icon="notUploaded ? CloudOff : null"
    :footer="canWait ? DialogFooterLayout.Stack : DialogFooterLayout.Row"
    :escape-closes="!ask.opened"
    @back="emit('answer', 'cancel')"
  >
    <p v-if="notUploaded" class="m-legacy-0">
      {{ t('cloud.inUse.olderText', { device: ask.device, when: saveWhenLabel(ask.at) }) }}
    </p>
    <p v-else class="m-legacy-0">{{ t('cloud.inUse.text', { n: minutes }, minutes) }}</p>
    <template #actions>
      <Button
        :variant="canWait ? ButtonVariant.Ghost : ButtonVariant.Soft"
        :size="ButtonSize.Medium"
        @click="emit('answer', 'cancel')"
      >
        {{ t('cloud.inUse.cancel') }}
      </Button>
      <Button
        :variant="canWait ? ButtonVariant.Soft : ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Play"
        icon-filled
        :data-nav-initial="canWait ? undefined : ''"
        @click="emit('answer', 'play')"
      >
        {{ t('cloud.inUse.play') }}
      </Button>
      <Button
        v-if="canWait"
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Hourglass"
        data-nav-initial
        @click="emit('answer', 'wait')"
      >
        {{ t('cloud.inUse.wait') }}
      </Button>
    </template>
  </FlowDialog>
</template>
