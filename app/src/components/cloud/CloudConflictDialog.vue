<script setup lang="ts">
// G04 «Due versioni del salvataggio» (Trello #31; frames r10-v06-g04): the game's save changed here
// and on another device since the last sync. A wide Dialog with the two versions side by side (on
// the phone one under the other, Kit «SaveConflict»): where each comes from («Questo computer» /
// «Questo telefono» / «Questa TV», the other device's name), «Più recente» on the newer one, when
// it was saved, the play time («—» when not known) and the size; «Tieni questa» on each keeps
// that one (the other stays among the backups) and turns while Drive answers, the other side
// waiting. «Decidi dopo» (Low, the first focus), B, Esc and the × put the question off: it stays
// in the status card. Shown outside the game only (CloudFlowOverlays).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type CloudChoice, type CloudGameConflict, type CloudVersion } from '@/emu'
import { ButtonEmphasis } from '@/design-system/components/button'
import type { CardFact } from '@/design-system/components/card'
import { Dialog, DialogSize, type DialogAction } from '@/design-system/components/dialog'
import { SaveConflict, SaveConflictSide } from '@/design-system/components/save-conflict'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { playTimeLabel, sizeLabel, whenLabel } from '@/i18n/labels'
import { applyStatus, dropConflict, failCloud } from './cloudState'

const props = defineProps<{ conflict: CloudGameConflict }>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()

type Side = Exclude<CloudChoice, 'both'>
const SIDES: Side[] = ['local', 'remote']
const newest = computed<Side>(() =>
  props.conflict.remote.modified > props.conflict.local.modified ? 'remote' : 'local',
)
/** The side being kept (its button turns); the other waits until Drive answered. */
const running = ref<Side | null>(null)
const open = ref(true)

const here = computed(() =>
  t(
    uiMode.tv
      ? 'cloud.devices.tv'
      : touchDensity.value
        ? 'cloud.devices.phone'
        : 'cloud.devices.desk',
  ),
)
const name = (side: Side) =>
  side === 'local' ? here.value : (props.conflict.remote.device ?? t('cloud.conflict.otherName'))
const facts = (v: CloudVersion): CardFact[] => [
  { label: t('saves.conflict.saved'), value: whenLabel(v.modified) },
  {
    label: t('saves.conflict.playTime'),
    value: v.playTime === null ? t('cloud.conflict.unknown') : playTimeLabel(v.playTime, true),
  },
  { label: t('saves.conflict.size'), value: sizeLabel(v.size) },
]

async function keep(side: Side) {
  if (running.value !== null) return
  running.value = side
  try {
    applyStatus(await emu.cloud.resolve(props.conflict.id, side))
    dropConflict(props.conflict.id)
  } catch (e) {
    failCloud(e)
  } finally {
    running.value = null
  }
}

const actions = computed<DialogAction[]>(() => [
  {
    label: t('cloud.conflict.later'),
    emphasis: ButtonEmphasis.Low,
    first: true,
    disabled: running.value !== null,
    run: () => {
      open.value = false
      dropConflict(props.conflict.id)
    },
  },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :size="DialogSize.Wide"
    :title="t('cloud.conflict.title', { title: conflict.title })"
    :text="t('cloud.conflict.text')"
    :actions="actions"
    :locked="running !== null"
    @exit="dropConflict(conflict.id)"
  >
    <SaveConflict>
      <SaveConflictSide
        v-for="side in SIDES"
        :key="side"
        :name="name(side)"
        :newest="newest === side"
        :facts="facts(conflict[side])"
        :busy="running === side"
        :disabled="running !== null && running !== side"
        @keep="keep(side)"
      />
    </SaveConflict>
  </Dialog>
</template>
