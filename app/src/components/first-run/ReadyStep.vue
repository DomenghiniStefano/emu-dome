<script setup lang="ts">
// S06 Ready: the game count, up to 3 covers, the optional imports (DeSmuME, the Google Drive
// sign-in, another folder or emulator), and how to open the quick menu.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import type { FolderImport } from '@/emu'
import type { ImportState } from './imports'
import type { ImportAction } from './useFirstRunImports'
import { readyCovers } from './library'
import { library } from '@/lib/library'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import ImportRow from './ImportRow.vue'
import DriveRow from './DriveRow.vue'
import StepLayout from './StepLayout.vue'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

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

const covers = computed(() => readyCovers(library.games))
const count = computed(() => library.games.length)
</script>

<template>
  <StepLayout centred wide>
    <Heading as="h1" :variant="HeadingVariant.Display">{{ t('firstRun.ready.title') }}</Heading>
    <p class="m-legacy-0 text-legacy-lead text-legacy-ink-muted tabular-nums">
      {{ t('firstRun.ready.count', { n: count }, count) }}
    </p>
    <div v-if="covers.length" class="flex gap-legacy-12" aria-hidden="true">
      <GameCover v-for="g in covers" :key="g.id" :size="CoverSize.Small" :game="g" :badge="false" />
    </div>
    <Heading as="h2" :variant="HeadingVariant.Overline" class="mt-legacy-8 self-stretch text-left">
      {{ t('firstRun.ready.optional') }}
    </Heading>
    <Card :variant="CardVariant.List" class="divide-y divide-legacy-line self-stretch">
      <ImportRow
        :name="t('firstRun.ready.desmume')"
        :hint="t('firstRun.ready.desmumeHint')"
        :state="imports.desmume"
        :busy="busy"
        :running="runningIn('desmume')"
        @pick="emit('pick', 'desmume')"
        @import="emit('import', 'desmume')"
      />
      <DriveRow />
      <ImportRow
        :name="t('firstRun.ready.other')"
        :hint="t('firstRun.ready.otherDesc')"
        :state="imports.any"
        :busy="busy"
        :running="runningIn('any')"
        @pick="emit('pick', 'any')"
        @import="emit('import', 'any')"
      />
    </Card>
    <p class="m-legacy-0 text-legacy-ink-muted">
      {{ phone ? t('firstRun.ready.hintPhone') : t('firstRun.ready.hintDesktop') }}
    </p>
  </StepLayout>
</template>
