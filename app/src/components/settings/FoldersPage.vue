<script setup lang="ts">
// «Cartelle dei giochi» (#471): a page of Settings › Libreria, opened by its «Gestisci cartelle»
// and by the library's (E01's Banner, «Aggiungi giochi»), in the page's place as «Novità» is; back
// returns where it came from. Its title and lead, «Cerca di nuovo i giochi» and «Aggiungi una
// cartella…» (in the head; on the phone at full width under the list), «Cartelle scelte»
// (FolderList: «Scollega» with «Annulla», «Scegli di nuovo…», «Apri» on a computer), then the
// settings' block «Ricerca» (the slot: the catalogue's rows, drawn by SettingsView).
// Controller: the shell's nav scope; B goes back (`useNavSection`); the focus starts on «Aggiungi
// una cartella…».
import { computed, onMounted, ref } from 'vue'
import { FolderPlus, RefreshCw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useAddGames } from '@/composables/useAddGames'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useFolderRemoval } from '@/composables/useFolderRemoval'
import { useRescan } from '@/composables/useRescan'
import { useErrorSink } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage } from '@/design-system/components/section-page'
import { emu } from '@/emu'
import { library } from '@/lib/library'
import { focusInitial, useNavSection } from '@/nav'
import FolderList from './FolderList.vue'
import { folderRows, type FolderRow } from './folders'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()
const layout = useDeviceLayout()
const phone = computed(() => layout.touchDensity.value)
/** «Apri»: a computer's file manager, not from the sofa. */
const canOpen = computed(() => layout.device.value === 'desktop' && !uiMode.tv)

const paths = computed(() => library.folders.map(f => f.path))
const rows = computed(() =>
  folderRows(
    paths.value,
    library.folders,
    library.games,
    library.scanning,
    t('library.folderUnnamed'),
  ),
)

const { busy, addFolder, replaceFolder } = useAddGames()
const replacing = computed(() => (busy.value?.kind === 'replace' ? busy.value.path : null))
const rechoose = (r: FolderRow) => replaceFolder(r.path, r.state === 'permissionLost')
const rescan = useRescan({ say: true })

const list = ref<{ $el: HTMLElement } | null>(null)
const addButton = ref<{ $el: HTMLElement } | null>(null)
const { removing, remove } = useFolderRemoval(() => paths.value, list, addButton, { undo: true })

const opening = ref<string | null>(null)
async function open(path: string) {
  if (opening.value) return
  opening.value = path
  try {
    await emu.library.openFolder(path)
  } catch (e) {
    failWith(e)
  } finally {
    opening.value = null
  }
}

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})
onMounted(() => root.value && focusInitial(root.value))
</script>

<template>
  <div ref="root" class="flex min-w-0 flex-col">
    <SectionPage
      as="div"
      grow
      :title="t('library.folders.title')"
      :lead="phone ? t('library.folders.leadPhone') : t('library.folders.lead')"
      :back="t('settings.pages.library.name')"
      @back="emit('close')"
    >
      <template v-if="!phone" #actions>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :icon="RefreshCw"
          :busy="rescan.busy.value"
          @click="rescan.rescan"
          >{{ t('library.folders.rescan') }}</Button
        >
        <Button
          ref="addButton"
          :emphasis="ButtonEmphasis.High"
          :icon="FolderPlus"
          :busy="busy?.kind === 'folder'"
          data-nav-initial
          @click="addFolder"
          >{{ t('library.folders.add') }}</Button
        >
      </template>
      <LabelledBlock
        :title="t('settings.library.folders.name')"
        :note="phone ? t('library.folders.notePhone') : t('library.folders.note')"
        :aside="phone ? undefined : t('settingsUi.onlyHere.desktop')"
      >
        <FolderList
          v-if="rows.length"
          ref="list"
          :rows="rows"
          :phone="phone"
          :can-open="canOpen"
          :removing="removing"
          :replacing="replacing"
          :opening="opening"
          @remove="remove"
          @rechoose="rechoose"
          @open="open"
        />
        <EmptyState
          v-else
          class="w-full"
          :shape="EmptyStateShape.Compact"
          :title="t('settings.library.folders.value.none')"
          :text="t('settings.library.folders.value.noneText')"
        />
        <template v-if="phone">
          <Button
            ref="addButton"
            block
            :emphasis="ButtonEmphasis.High"
            :icon="FolderPlus"
            :busy="busy?.kind === 'folder'"
            data-nav-initial
            @click="addFolder"
            >{{ t('library.folders.add') }}</Button
          >
          <Button
            block
            :emphasis="ButtonEmphasis.Low"
            :icon="RefreshCw"
            :busy="rescan.busy.value"
            @click="rescan.rescan"
            >{{ t('library.folders.rescan') }}</Button
          >
        </template>
      </LabelledBlock>
      <slot />
    </SectionPage>
  </div>
</template>
