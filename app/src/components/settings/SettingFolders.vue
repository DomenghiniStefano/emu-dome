<script setup lang="ts">
// The game folders (`folders`, `library.folders`; Screens r11 «Libreria»): each with its games, or
// why it cannot be read now (what to do about it is in the library's banner, E01), and «Togli»;
// then «Aggiungi una cartella…». Changed through the library, which rescans and updates the
// setting. A path is never cut: two folders may differ only at its end.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Folder, FolderPlus, X } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem } from '@/design-system/components/list'
import { focusAfterRemoval, gamesIn } from '@/components/first-run/library'
import { emu, type LibraryFolder } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { folderLabel, library } from '@/lib/library'

const props = defineProps<{
  folders: string[]
  addText: string
  disabled: boolean
  /** The id of the row's name, which names the list. */
  labelledby?: string
}>()
const { t } = useI18n()
const streamer = useStreamerMode()
const failWith = useErrorSink()
/** The folder picker is open: «Aggiungi una cartella…» turns. */
const adding = ref(false)
/** The folder being removed: its button turns. */
const removing = ref<string | null>(null)
/** The removed row's place, until the list without it is drawn: its X held the focus. */
const refocus = ref<number | null>(null)
const list = ref<{ $el: HTMLElement } | null>(null)
const addButton = ref<{ $el: HTMLElement } | null>(null)

/** Its games, or why it cannot be read; nothing until the library has listed it. */
function folderSub(folder: LibraryFolder | undefined): string | undefined {
  if (!folder) return undefined
  if (folder.access !== 'reachable') return t(`settings.library.folders.value.${folder.access}`)
  const n = gamesIn(library.games, folder.path)
  return t('firstRun.games.count', { n }, n)
}
const rows = computed(() =>
  props.folders.map(path => ({
    path,
    name: streamer.folder(folderLabel(library.folders, path, t('library.folderUnnamed'))),
    sub: folderSub(library.folders.find(f => f.path === path)),
  })),
)

async function remove(path: string) {
  if (removing.value !== null) return
  removing.value = path
  refocus.value = props.folders.indexOf(path)
  try {
    await emu.library.removeFolder(path)
  } catch (e) {
    refocus.value = null
    failWith(e)
  } finally {
    removing.value = null
  }
}
async function add() {
  if (adding.value) return
  adding.value = true
  try {
    await emu.library.chooseFolder()
  } catch (e) {
    failWith(e)
  } finally {
    adding.value = false
  }
}

// The row goes with its focused X: the focus moves to the next row's X, else the previous one's,
// else «Aggiungi una cartella…», unless it was moved elsewhere meanwhile.
watch(
  () => props.folders.length,
  () => {
    const removed = refocus.value
    refocus.value = null
    if (removed === null || document.activeElement !== document.body) return
    const xs = [...(list.value?.$el.querySelectorAll<HTMLElement>('[data-slot="ed-btn"]') ?? [])]
    const at = focusAfterRemoval(removed, xs.length)
    ;(at < 0 ? addButton.value?.$el : xs[at])?.focus()
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="flex w-full flex-col items-start gap-2">
    <List v-if="rows.length" ref="list" class="w-full" :aria-labelledby="labelledby">
      <ListItem
        v-for="f in rows"
        :key="f.path"
        as="div"
        :icon="Folder"
        :title="f.name"
        :sub="f.sub"
      >
        <template #title>
          <span class="wrap-anywhere whitespace-normal">{{ f.name }}</span>
        </template>
        <template #trail>
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="X"
            :label="t('settings.library.folders.value.remove', { path: f.name })"
            :disabled="disabled"
            :busy="removing === f.path"
            @click="remove(f.path)"
          />
        </template>
      </ListItem>
    </List>
    <EmptyState
      v-else
      class="w-full"
      :shape="EmptyStateShape.Compact"
      :title="t('settings.library.folders.value.none')"
      :text="t('settings.library.folders.value.noneText')"
    />
    <Button
      ref="addButton"
      :size="ButtonSize.Small"
      :icon="FolderPlus"
      :disabled="disabled"
      :busy="adding"
      @click="add"
    >
      {{ addText }}
    </Button>
  </div>
</template>
