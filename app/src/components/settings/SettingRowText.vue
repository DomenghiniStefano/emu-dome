<script setup lang="ts">
// A setting's name and description, with its marks: the accent dot and «Modificato» when it is
// changed at this level, «Solo su questo computer» for a per-device value; the slot is a line under
// the description (the row's «Ripristina» / «Come in …»). A locked row fades
// this text and greys the name (the control beside it keeps its colour).
import { useI18n, type MessageKey } from '@/i18n/typed'
import type { SettingDevice } from '@/emu'
import { Badge } from '@/design-system-legacy/components/badge'

defineProps<{
  name: string
  desc: string
  changedHere: boolean
  /** The device a per-device value belongs to, when it is one. */
  onlyOn: SettingDevice | null
  locked: boolean
  /** Why a locked row is locked, in a few words (`levelTag`), when the page says it once. */
  tag?: MessageKey | null
}>()

const { t } = useI18n()
</script>

<template>
  <div
    class="flex min-w-legacy-0 flex-1 basis-legacy-setting-text flex-col"
    :class="{ 'opacity-legacy-locked': locked }"
  >
    <div class="flex flex-wrap items-center gap-legacy-8">
      <span
        v-if="changedHere"
        class="size-legacy-6 rounded-full bg-legacy-accent-text"
        aria-hidden="true"
      ></span>
      <span class="font-legacy-medium" :class="{ 'text-legacy-ink-muted': locked }">{{
        name
      }}</span>
      <span v-if="changedHere" class="text-legacy-caption text-legacy-accent-text">
        {{ t('settingsUi.changed') }}
        <span class="sr-only">{{ t('settingsUi.changedSr') }}</span>
      </span>
      <Badge v-if="tag">{{ t(tag) }}</Badge>
      <Badge v-if="onlyOn">{{ t(`settingsUi.onlyHere.${onlyOn}`) }}</Badge>
    </div>
    <div class="text-legacy-caption text-legacy-ink-muted">{{ desc }}</div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-legacy-8 text-legacy-caption">
      <slot />
    </div>
  </div>
</template>
