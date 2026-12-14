<script setup lang="ts">
// The folder question (docs/decisions.md, «EmuDome's folder on Drive»): which Google Drive folder
// EmuDome keeps the saves in. The folders of EmuDome found there (another device's, wherever the
// user moved it) with «Usa questa cartella», or a new one named by the user (EmuDome's name filled
// in) with «Crea la cartella».
// - Right after a sign-in with no folder remembered on this device (`chooseFolder`; App.vue shows
//   it outside the game, over the first run too): «Più tardi» (B, Esc) leaves it to EmuDome, the
//   folder found, else a new «EmuDome». The sync waits for the answer.
// - From the Cloud section's «Cambia cartella» (`changing`): the folder in use is marked «In uso»
//   and cannot be chosen again; «Annulla» (B, Esc) closes it with nothing changed; an answer that
//   went through closes it. Nothing is deleted on either side: the old folder stays on Drive as it
//   is and the next sync works against the new one.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check, FolderPlus, LoaderCircle } from '@lucide/vue'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import { RadioGroup, RadioGroupItem } from '@/design-system-legacy/components/radio-group'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { saveWhenLabel } from '@/i18n/labels'
import { nameReady } from './cloudFolder'
import { useFolderQuestion } from './useCloudFolder'

const props = withDefaults(defineProps<{ changing?: boolean }>(), { changing: false })
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const q = useFolderQuestion(() => emit('close'))

function pick(value: unknown) {
  const found = q.folders.value?.find(f => f.id === value)
  if (found) q.chosen.value = found.id
}

/** The chosen folder is the one in use: nothing to change. */
const chosenInUse = computed(
  () => q.folders.value?.find(f => f.id === q.chosen.value)?.current ?? false,
)
/** B, Esc and the quiet button: put off (after a sign-in), or leave it as it was (changing). */
const back = () => (props.changing ? emit('close') : q.skip())

const devicesLine = (devices: string[]) =>
  devices.length === 0
    ? t('cloud.folder.noDevices')
    : t('cloud.folder.devices', { names: devices.join(', ') })
</script>

<template>
  <FlowDialog
    :title="changing ? t('cloud.folder.changeTitle') : t('cloud.folder.title')"
    escape-closes
    @back="back"
  >
    <p v-if="changing" class="m-legacy-0">{{ t('cloud.folder.changeText') }}</p>
    <div v-if="q.folders.value === null" class="flex items-center gap-legacy-8" role="status">
      <LoaderCircle
        class="flex-none animate-legacy-busy-spin text-legacy-ink-muted"
        :size="18"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <p class="m-legacy-0">{{ t('cloud.folder.looking') }}</p>
    </div>
    <template v-else-if="q.folders.value.length">
      <p v-if="!changing" class="m-legacy-0">{{ t('cloud.folder.found') }}</p>
      <RadioGroup
        :model-value="q.chosen.value ?? undefined"
        class="flex flex-col gap-legacy-4"
        :aria-label="t('cloud.folder.list')"
        @update:model-value="pick"
      >
        <RadioGroupItem v-for="f in q.folders.value" :key="f.id" :value="f.id">
          <Card
            as="button"
            :variant="CardVariant.ListItem"
            :selected="q.chosen.value === f.id"
            class="flex-col items-start gap-legacy-2"
            :data-nav-initial="q.chosen.value === f.id ? '' : undefined"
          >
            <span class="flex flex-wrap items-center gap-legacy-8">
              <span class="font-legacy-semibold text-legacy-ink wrap-anywhere">{{ f.name }}</span>
              <Badge
                v-if="changing && f.current"
                :variant="BadgeVariant.Neutral"
                :size="BadgeSize.Pill"
              >
                {{ t('cloud.folder.inUse') }}
              </Badge>
            </span>
            <span class="text-legacy-caption text-legacy-ink-muted wrap-anywhere">
              {{ devicesLine(f.devices) }}
            </span>
            <span class="text-legacy-caption text-legacy-ink-muted tabular-nums">
              {{ t('cloud.folder.changed', { when: saveWhenLabel(f.modified) }) }}
            </span>
          </Card>
        </RadioGroupItem>
      </RadioGroup>
      <p class="m-legacy-0">{{ t('cloud.folder.orNew') }}</p>
    </template>
    <p v-else class="m-legacy-0">{{ t('cloud.folder.none') }}</p>
    <div v-if="q.folders.value !== null" class="flex flex-wrap items-center gap-legacy-8">
      <Input
        v-model="q.name.value"
        :variant="InputVariant.Block"
        class="min-w-legacy-0 flex-1 basis-legacy-tile-min"
        :aria-label="t('cloud.folder.name')"
        :placeholder="t('cloud.folder.name')"
        :disabled="q.busy.value"
        :data-nav-initial="q.folders.value.length ? undefined : ''"
        @keydown.enter="q.create"
      />
      <Button
        :variant="q.folders.value.length ? ButtonVariant.Soft : ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="FolderPlus"
        :loading="q.running.value === 'create'"
        :disabled="(q.busy.value && q.running.value !== 'create') || !nameReady(q.name.value)"
        @click="q.create"
      >
        {{ t('cloud.folder.create') }}
      </Button>
    </div>
    <template #actions>
      <Button
        :size="ButtonSize.Medium"
        :loading="q.running.value === 'skip'"
        :disabled="q.busy.value && q.running.value !== 'skip'"
        @click="back"
      >
        {{ changing ? t('cloud.folder.cancel') : t('cloud.folder.later') }}
      </Button>
      <Button
        v-if="q.folders.value?.length"
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Check"
        :loading="q.running.value === 'use'"
        :disabled="
          (q.busy.value && q.running.value !== 'use') ||
          q.chosen.value === null ||
          (changing && chosenInUse)
        "
        @click="q.use"
      >
        {{ t('cloud.folder.use') }}
      </Button>
    </template>
  </FlowDialog>
</template>
