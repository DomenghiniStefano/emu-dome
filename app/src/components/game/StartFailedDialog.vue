<script setup lang="ts">
// G02: the game could not start, and why. When the failure is about a file or a folder (Trello
// #128) its name leads, then the reason, then where it is on a muted line: at most two lines,
// broken anywhere (an Android URI or a deep path has no spaces), the whole of it in the tooltip.
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Check } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogTone } from '@/design-system-legacy/components/dialog'
import FlowDialog from './FlowDialog.vue'

defineProps<{ title: string; reason: string; file: string | null; path: string | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
</script>

<template>
  <FlowDialog
    :title="t('flow.startFailed', { title })"
    :tone="DialogTone.Danger"
    @back="emit('close')"
  >
    <p v-if="file" class="m-legacy-0 font-legacy-semibold wrap-anywhere text-legacy-ink">
      {{ streamer.path(file) }}
    </p>
    <p class="m-legacy-0">{{ reason }}</p>
    <!-- Streamer mode: the file's name above is all that shows of where it is. -->
    <p
      v-if="path && !streamer.on.value"
      class="m-legacy-0 line-clamp-2 text-legacy-caption break-all text-legacy-ink-muted"
      :title="path"
    >
      {{ path }}
    </p>
    <template #actions>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Check"
        data-nav-initial
        @click="emit('close')"
      >
        {{ t('flow.gotIt') }}
      </Button>
    </template>
  </FlowDialog>
</template>
