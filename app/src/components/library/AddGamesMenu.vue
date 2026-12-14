<script setup lang="ts">
// «Aggiungi giochi» (the library's toolbar, the phone's included): the «+» with its words, and
// under it a menu of the two ways games come in: a folder (its games found and followed) or files
// picked one by one (where Android refuses a folder, Download, its files can still be
// picked). `short`: the phone's narrow row, «Aggiungi». `adding`: a picker is open, the button
// turns and a second press does nothing.
// On the DropdownMenu primitive hanging from the button, as «…» of a game: the button toggles it
// (A on the controller and a click alike), the first item takes the focus, B / Esc / a click
// outside close it and the focus goes back to the button.
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FilePlus, FolderPlus, Plus } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/design-system-legacy/components/dropdown-menu'

const props = defineProps<{ short?: boolean; adding?: boolean; size?: ButtonSize }>()
const emit = defineEmits<{ addFolder: []; addFiles: [] }>()

const { t } = useI18n()

const open = ref(false)
const button = ref<{ $el: HTMLElement } | null>(null)
const anchor = computed(() => button.value?.$el ?? null)

function toggle() {
  if (props.adding) return
  open.value = !open.value
}
async function close() {
  open.value = false
  await nextTick()
  anchor.value?.focus()
}
function choose(way: 'addFolder' | 'addFiles') {
  open.value = false
  if (way === 'addFolder') emit('addFolder')
  else emit('addFiles')
}
</script>

<template>
  <Button
    ref="button"
    :size="size"
    :icon="Plus"
    :loading="adding"
    :aria-expanded="open"
    aria-haspopup="menu"
    @click="toggle"
  >
    {{ t(short ? 'library.addGamesShort' : 'library.addGames') }}
  </Button>
  <DropdownMenu v-if="open" :open="true" @update:open="o => o || close()">
    <DropdownMenuContent :anchor="anchor" :aria-label="t('library.addGames')">
      <DropdownMenuItem @select.prevent="choose('addFolder')">
        <Button
          :variant="ButtonVariant.Menu"
          :size="ButtonSize.MenuItem"
          :icon="FolderPlus"
          data-nav-initial
        >
          {{ t('library.chooseFolder') }}
        </Button>
      </DropdownMenuItem>
      <DropdownMenuItem @select.prevent="choose('addFiles')">
        <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="FilePlus">
          {{ t('library.chooseFiles') }}
        </Button>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
