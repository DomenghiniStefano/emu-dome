<script setup lang="ts">
// The Cloud section's head once signed in (#190): «Cloud» and «Sincronizza ora» (every game's
// saves both ways, the settings, the library list), which turns while it runs and takes the
// section's first focus. The account and the folder are in the status card's line («Gestisci»).
import { useI18n } from '@/i18n/typed'
import { RefreshCw } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'
import { Heading } from '@/design-system-legacy/components/heading'

defineProps<{
  /** «Sincronizza ora» pressed here is running: the button turns. */
  syncingNow: boolean
  /** Something else runs (a pull, a push, a game file): the button waits. */
  busy: boolean
}>()
const emit = defineEmits<{ syncNow: [] }>()
const { t } = useI18n()
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-x-legacy-12 gap-y-legacy-4">
    <Heading as="h1">{{ t('shell.cloud') }}</Heading>
    <Button
      :disabled="busy && !syncingNow"
      :loading="syncingNow"
      :icon="RefreshCw"
      data-nav-initial
      @click="emit('syncNow')"
    >
      {{ t('cloud.status.syncNow') }}
    </Button>
  </header>
</template>
