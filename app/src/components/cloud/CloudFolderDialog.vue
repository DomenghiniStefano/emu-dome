<script setup lang="ts">
// The folder question (docs/decisions.md, «EmuDome's folder on Drive»), right after a sign-in
// with no folder remembered on this device (`chooseFolder`): which Google Drive folder EmuDome
// keeps the saves in. The folders of EmuDome found there (another device's, wherever the user
// moved it) with «Usa questa cartella», or a new one named by the user (EmuDome's name filled in)
// with «Crea la cartella». «Più tardi» (B, Esc) leaves it to EmuDome: the folder found, else a
// new «EmuDome». The sync waits for the answer. A functional placeholder until it is designed.
// App.vue shows it outside the game, over the first run too.
import { useI18n } from 'vue-i18n'
import { Check, FolderPlus } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Card, CardVariant } from '@/design-system/components/card'
import { Input, InputVariant } from '@/design-system/components/input'
import { Progress } from '@/design-system/components/progress'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { saveWhenLabel } from '@/i18n/labels'
import { nameReady } from './cloudFolder'
import { useFolderQuestion } from './useCloudFolder'

const { t } = useI18n()
const q = useFolderQuestion()

function pick(value: unknown) {
  const found = q.folders.value?.find(f => f.id === value)
  if (found) q.chosen.value = found.id
}

const devicesLine = (devices: string[]) =>
  devices.length === 0
    ? t('cloud.folder.noDevices')
    : t('cloud.folder.devices', { names: devices.join(', ') })
</script>

<template>
  <FlowDialog :title="t('cloud.folder.title')" escape-closes @back="q.skip">
    <div v-if="q.folders.value === null" class="flex flex-col gap-8" role="status">
      <p class="m-0">{{ t('cloud.folder.looking') }}</p>
      <Progress class="w-progress max-w-full" :label="t('cloud.folder.list')" />
    </div>
    <template v-else-if="q.folders.value.length">
      <p class="m-0">{{ t('cloud.folder.found') }}</p>
      <RadioGroup
        :model-value="q.chosen.value ?? undefined"
        class="flex flex-col gap-4"
        :aria-label="t('cloud.folder.list')"
        @update:model-value="pick"
      >
        <RadioGroupItem v-for="f in q.folders.value" :key="f.id" :value="f.id">
          <Card
            as="button"
            :variant="CardVariant.ListItem"
            :selected="q.chosen.value === f.id"
            class="flex-col items-start gap-2"
            :data-nav-initial="q.chosen.value === f.id ? '' : undefined"
          >
            <span class="font-semibold text-ink wrap-anywhere">{{ f.name }}</span>
            <span class="text-caption text-ink-muted wrap-anywhere">
              {{ devicesLine(f.devices) }}
            </span>
            <span class="text-caption text-ink-muted tabular-nums">
              {{ t('cloud.folder.changed', { when: saveWhenLabel(f.modified) }) }}
            </span>
          </Card>
        </RadioGroupItem>
      </RadioGroup>
      <p class="m-0">{{ t('cloud.folder.orNew') }}</p>
    </template>
    <p v-else class="m-0">{{ t('cloud.folder.none') }}</p>
    <div v-if="q.folders.value !== null" class="flex flex-wrap items-center gap-8">
      <Input
        v-model="q.name.value"
        :variant="InputVariant.Block"
        class="min-w-0 flex-1 basis-tile-min"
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
        @click="q.skip"
      >
        {{ t('cloud.folder.later') }}
      </Button>
      <Button
        v-if="q.folders.value?.length"
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Check"
        :loading="q.running.value === 'use'"
        :disabled="(q.busy.value && q.running.value !== 'use') || q.chosen.value === null"
        @click="q.use"
      >
        {{ t('cloud.folder.use') }}
      </Button>
    </template>
  </FlowDialog>
</template>
