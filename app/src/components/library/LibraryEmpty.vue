<script setup lang="ts">
// The library with no games (Kit «EmptyState», r02 L02): «Aggiungi i tuoi giochi», «Scegli una
// cartella…» (the High: the view has no other; the backend adds and scans it) and «Apri un file…»
// (each file joins on its own: where Android refuses a folder, Download, its files can still be
// chosen), the consoles at its foot. On the desktop framed, where games and folders can be dragged
// (the drop scrim, LibraryDropTarget, covers the page meanwhile); on the phone and in TV the page's
// shape, nothing to drag. A library that could not be read says so under it.
import { FilePlus, FolderOpen, Library } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { uiMode } from '@/composables/useUiMode'
import { tvLibraryAt } from '@/components/library/tv/tvLibraryAt'
import { EMPTY } from './variants'

const props = defineProps<{
  error: string | null
  /** The phone: nothing to drag onto it. */
  phone: boolean
  /** `choosing` / `addingFiles`: the folder / files picker is open; its button is busy. */
  choosing?: boolean
  addingFiles?: boolean
}>()
const emit = defineEmits<{ chooseFolder: []; addFiles: [] }>()
const { t } = useI18n()

const framed = computed(() => !props.phone && !uiMode.tv)
// The TV keys' bar names what its buttons do, not a cover's keys (r02 L02 `-t`).
onMounted(() => (tvLibraryAt.value = 'empty'))
onBeforeUnmount(() => (tvLibraryAt.value = 'cover'))
</script>

<template>
  <EmptyState
    :shape="framed ? EmptyStateShape.Framed : EmptyStateShape.Page"
    :icon="Library"
    :title="t('library.emptyTitle')"
    :text="t(framed ? 'library.emptyLead' : 'library.emptyLeadTouch')"
    :class="EMPTY"
  >
    <template #actions>
      <Button
        :emphasis="ButtonEmphasis.High"
        :icon="FolderOpen"
        :busy="choosing"
        data-nav-initial
        @click="emit('chooseFolder')"
        >{{ t('library.chooseFolder') }}</Button
      >
      <Button :icon="FilePlus" :busy="addingFiles" @click="emit('addFiles')">{{
        t('library.chooseFiles')
      }}</Button>
    </template>
    <template #foot>
      {{ t('library.emptyFoot') }}
      <FieldNote v-if="error" :tone="NoteTone.Error" role="alert">{{ error }}</FieldNote>
    </template>
  </EmptyState>
</template>
