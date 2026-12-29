<script setup lang="ts">
// «Cartella dei salvataggi» (`saves.savedir`, #511), Settings › Salvataggi › «Cartella»: the row
// as frames a11-037 / a11-038 draw it (an `ed-item` that opens something, its name), with the
// folder the saves are in as its sub («Cartella di EmuDome» when it is EmuDome's own) and the
// chevron of a row that opens a page, without «Prossimamente». It opens SavesFolderDialog. On the
// phone it is unavailable, its reason in the sub (`settingsUi.lockedDesktop`): a folder picked
// there is a document tree, and the cores take their save folder as a path.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Badge } from '@/design-system/components/badge'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import { useFocusKeptOnUnmount } from '@/design-system/components/setting-row'
import { ignore } from '@/lib/errors'
import SavesFolderDialog from './SavesFolderDialog.vue'
import { useSavesFolder } from './useSavesFolder'

const props = defineProps<{
  settingKey: string
  title: string
  /** Why it cannot be used here (the phone), in place of the folder. */
  locked?: string
  disabled: boolean
  /** «Solo su questo computer». */
  badge?: string
}>()
const { t } = useI18n()
const streamer = useStreamerMode()
const {
  location,
  open,
  step,
  mode,
  target,
  picking,
  finding,
  progress,
  failed,
  load,
  show,
  pick,
  home,
  move,
} = useSavesFolder()

const sub = computed(() => {
  if (props.locked) return props.locked
  const at = location.value
  if (!at) return undefined
  return at.custom ? streamer.folder(at.folder) : t('savesFolder.default')
})

// Gone while it holds the focus («Solo le modificate»): handed on as every setting row does.
const item = ref<{ $el: HTMLElement } | null>(null)
useFocusKeptOnUnmount(() => item.value?.$el)

function press() {
  if (!props.disabled) show()
}

onMounted(() => {
  if (!props.disabled) ignore(load(), 'load reports its own failure')
})
</script>

<template>
  <ListItem
    ref="item"
    :data-setting-key="settingKey"
    :title="title"
    :sub="sub"
    :trail="ListItemTrail.Page"
    :disabled="disabled"
    @click="press"
  >
    <template v-if="badge" #trail>
      <Badge>{{ badge }}</Badge>
    </template>
  </ListItem>
  <SavesFolderDialog
    v-model:open="open"
    :location="location"
    :step="step"
    :mode="mode"
    :target="target"
    :picking="picking"
    :finding="finding"
    :progress="progress"
    :failed="failed"
    @pick="ignore(pick(), 'pick shows its own failure')"
    @home="home"
    @move="ignore(move(), 'move shows its own failure')"
  />
</template>
