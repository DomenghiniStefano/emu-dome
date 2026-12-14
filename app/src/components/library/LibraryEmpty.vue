<script setup lang="ts">
// Library with no games (design L02, Stati board): choose a folder (the backend adds and scans
// it), choose files (each joins the library on its own: where Android refuses a folder, Download,
// its files can still be chosen), or drag games or folders onto the window (App.vue).
// On a touch screen nothing can be dragged onto the window: the lead does not offer it (#29).
import { useI18n } from '@/i18n/typed'
import { FilePlus, FolderOpen, Library } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { EmptyState, EmptyStateVariant } from '@/design-system-legacy/components/empty-state'
import { useDeviceLayout } from '@/composables/useDeviceLayout'

// `choosing` / `addingFiles`: the folder / files picker is open; its button turns.
defineProps<{ error: string | null; choosing?: boolean; addingFiles?: boolean }>()
const emit = defineEmits<{ chooseFolder: []; addFiles: [] }>()

const { t } = useI18n()
const { coarse } = useDeviceLayout()
</script>

<template>
  <div class="grid flex-1 place-items-center">
    <EmptyState
      :variant="EmptyStateVariant.Framed"
      :icon="Library"
      :title="t('library.emptyTitle')"
      title-as="h1"
      :text="t(coarse ? 'library.emptyLeadTouch' : 'library.emptyLead')"
    >
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="FolderOpen"
        :loading="choosing"
        data-nav-initial
        @click="emit('chooseFolder')"
      >
        {{ t('library.chooseFolder') }}
      </Button>
      <Button
        :size="ButtonSize.Medium"
        :icon="FilePlus"
        :loading="addingFiles"
        @click="emit('addFiles')"
      >
        {{ t('library.chooseFiles') }}
      </Button>
      <template #footer>
        <p v-if="error" class="m-legacy-0 text-legacy-danger" role="alert">{{ error }}</p>
      </template>
    </EmptyState>
  </div>
</template>
