<script setup lang="ts">
// S06 Ready (Screens r01-s06): the game count, up to 3 covers, the optional imports (DeSmuME,
// another folder or emulator, the Google Drive sign-in), and how to open the quick menu: under
// the imports on a computer, above them on the phone.
import { computed } from 'vue'
import { Menu } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { FieldNote } from '@/design-system/components/field'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import type { FolderImport } from '@/emu'
import type { ImportState } from './imports'
import type { ImportAction } from './useFirstRunImports'
import { readyCovers } from './library'
import { library } from '@/lib/library'
import ImportRow from './ImportRow.vue'
import DriveRow from './DriveRow.vue'

const props = defineProps<{
  phone: boolean
  imports: Record<FolderImport, ImportState>
  busy: boolean
  /** The row's action running, by folder: the row's button turns. */
  running: { what: FolderImport; kind: ImportAction } | null
}>()

/** The action running in one folder's row, null for the other row. */
const runningIn = (what: FolderImport): ImportAction | null =>
  props.running?.what === what ? props.running.kind : null
const emit = defineEmits<{ pick: [what: FolderImport]; import: [what: FolderImport] }>()
const { t } = useI18n()

const covers = computed(() =>
  readyCovers(library.games).map(g => ({
    id: g.id,
    title: g.title,
    color: g.colour,
    src: g.cover === 'user' ? (g.coverUrl ?? undefined) : undefined,
    icon: g.cover === 'icon' ? (g.coverUrl ?? undefined) : undefined,
  })),
)
const count = computed(() => library.games.length)
</script>

<template>
  <p
    data-slot="ed-page__lead"
    class="m-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-pretty text-ink-muted tabular-nums tv:font-book"
  >
    {{ t('firstRun.ready.count', { n: count }, count) }}
  </p>
  <div v-if="covers.length" class="flex gap-(--d-scene-list-gap)" aria-hidden="true">
    <GameCover
      v-for="c in covers"
      :key="c.id"
      :title="c.title"
      :color="c.color"
      :src="c.src"
      :icon="c.icon"
      :size="CoverSize.Small"
    />
  </div>
  <FieldNote v-if="phone">
    <i18n-t keypath="firstRun.ready.hintPhone" scope="global">
      <template #menu>
        <Kbd :shape="KbdShape.Dpad" :icon="Menu" :label="t('toolbar.quickMenu')" />
      </template>
    </i18n-t>
  </FieldNote>
  <LabelledBlock :title="t('firstRun.ready.optional')">
    <List>
      <ImportRow
        :name="t('firstRun.ready.desmume')"
        :short="t('firstRun.ready.desmume')"
        :hint="t('firstRun.ready.desmumeHint')"
        :state="imports.desmume"
        :busy="busy"
        :running="runningIn('desmume')"
        @pick="emit('pick', 'desmume')"
        @import="emit('import', 'desmume')"
      />
      <ImportRow
        :name="t('firstRun.ready.other')"
        :short="t('firstRun.ready.otherShort')"
        :hint="t('firstRun.ready.otherDesc')"
        :state="imports.any"
        :busy="busy"
        :running="runningIn('any')"
        @pick="emit('pick', 'any')"
        @import="emit('import', 'any')"
      />
      <DriveRow />
    </List>
  </LabelledBlock>
  <FieldNote v-if="!phone" class="text-center">
    <i18n-t keypath="firstRun.ready.hintDesktop" scope="global">
      <template #esc>
        <Kbd>{{ t('flow.hintEsc') }}</Kbd>
      </template>
      <template #home>
        <Kbd :shape="KbdShape.Shoulder">{{ t('flow.hintHome') }}</Kbd>
      </template>
    </i18n-t>
  </FieldNote>
</template>
