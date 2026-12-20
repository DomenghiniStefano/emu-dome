<script setup lang="ts">
// The folder question (docs/decisions.md, «EmuDome's folder on Drive»): which Google Drive folder
// EmuDome keeps the saves in. The folders of EmuDome found there (another device's, wherever the
// user moved it) as a RadioGroup, each with which devices used it and when it last changed, and
// «Usa questa cartella» (High); or a new one named by the user (EmuDome's name filled in) with
// «Crea la cartella» (Medium beside the folders found, High when none was found; Enter in the
// field too). Kit «Dialog» and «RadioGroup» (no frame of its own: the r10 frames stop at «Cambia»).
// - Right after a sign-in with no folder remembered on this device (`chooseFolder`; App.vue shows
//   it outside the game, over the first run too): «Più tardi» (B, Esc, the ×) leaves it to
//   EmuDome, the folder found, else a new «EmuDome». The sync waits for the answer: the dialog
//   stays until the status no longer asks.
// - From the Cloud section's «Cambia» (`changing`): the folder in use says «In uso» and cannot be
//   chosen again; «Annulla» (B, Esc, the ×) closes it with nothing changed; an answer that went
//   through closes it. Nothing is deleted on either side: the old folder stays on Drive as it is
//   and the next sync works against the new one.
// One answer at a time: the one sent turns, the others wait, and nothing closes it meanwhile.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check, FolderPlus } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { CardText } from '@/design-system/components/card'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { Input } from '@/design-system/components/input'
import { Progress } from '@/design-system/components/progress'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { saveWhenLabel } from '@/i18n/labels'
import { nameReady } from './cloudFolder'
import { useFolderQuestion } from './useCloudFolder'
import { FOLDER_BODY, FOLDER_NAME, FOLDER_NEW } from './variants'

const props = withDefaults(defineProps<{ changing?: boolean }>(), { changing: false })
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const q = useFolderQuestion(() => emit('close'))
const open = ref(true)

const chosen = computed({
  get: () => q.chosen.value ?? '',
  set: (id: string) => {
    if (q.folders.value?.some(f => f.id === id)) q.chosen.value = id
  },
})
/** The chosen folder is the one in use: nothing to change. */
const chosenInUse = computed(
  () => q.folders.value?.find(f => f.id === q.chosen.value)?.current ?? false,
)
const found = computed(() => q.folders.value?.length ?? 0)
/** B, Esc, the × and the quiet action: put off (after a sign-in), or leave it as it was. */
function back() {
  if (q.busy.value) return
  if (props.changing) emit('close')
  else q.skip()
}

/** Under a folder's name: in use (changing only), who used it, when it last changed. */
function hint(f: { devices: string[]; modified: number; current: boolean }): string {
  const who =
    f.devices.length === 0
      ? t('cloud.folder.noDevices')
      : t('cloud.folder.devices', { names: f.devices.join(', ') })
  const parts = [who, t('cloud.folder.changed', { when: saveWhenLabel(f.modified) })]
  return (props.changing && f.current ? [t('cloud.folder.inUse'), ...parts] : parts).join(' · ')
}

function create() {
  if (!q.busy.value) q.create()
}

const actions = computed<DialogAction[]>(() => {
  const running = q.running.value
  const list: DialogAction[] = [
    {
      label: props.changing ? t('cloud.folder.cancel') : t('cloud.folder.later'),
      emphasis: ButtonEmphasis.Low,
      busy: running === 'skip',
      disabled: q.busy.value && running !== 'skip',
      run: back,
    },
  ]
  if (found.value)
    list.push({
      label: t('cloud.folder.use'),
      icon: Check,
      emphasis: ButtonEmphasis.High,
      busy: running === 'use',
      disabled:
        (q.busy.value && running !== 'use') ||
        q.chosen.value === null ||
        (props.changing && chosenInUse.value),
      run: q.use,
    })
  return list
})
</script>

<template>
  <Dialog
    :open="open"
    :title="changing ? t('cloud.folder.changeTitle') : t('cloud.folder.title')"
    :text="changing ? t('cloud.folder.changeText') : undefined"
    :actions="actions"
    @update:open="v => (open = v || !changing || q.busy.value)"
    @exit="back"
  >
    <div :class="FOLDER_BODY">
      <Progress v-if="q.folders.value === null" :label="t('cloud.folder.looking')" />
      <template v-else>
        <template v-if="found">
          <CardText v-if="!changing">{{ t('cloud.folder.found') }}</CardText>
          <RadioGroup v-model="chosen" :label="t('cloud.folder.list')" :disabled="q.busy.value">
            <RadioGroupItem
              v-for="f in q.folders.value"
              :key="f.id"
              :value="f.id"
              :hint="hint(f)"
              >{{ f.name }}</RadioGroupItem
            >
          </RadioGroup>
          <CardText>{{ t('cloud.folder.orNew') }}</CardText>
        </template>
        <CardText v-else>{{ t('cloud.folder.none') }}</CardText>
        <div :class="FOLDER_NEW">
          <Input
            v-model="q.name.value"
            :class="FOLDER_NAME"
            :aria-label="t('cloud.folder.name')"
            :placeholder="t('cloud.folder.name')"
            :disabled="q.busy.value"
            :data-nav-initial="found ? undefined : ''"
            @keydown.enter="create"
          />
          <Button
            :emphasis="found ? ButtonEmphasis.Medium : ButtonEmphasis.High"
            :icon="FolderPlus"
            :busy="q.running.value === 'create'"
            :disabled="(q.busy.value && q.running.value !== 'create') || !nameReady(q.name.value)"
            @click="create"
            >{{ t('cloud.folder.create') }}</Button
          >
        </div>
      </template>
    </div>
  </Dialog>
</template>
