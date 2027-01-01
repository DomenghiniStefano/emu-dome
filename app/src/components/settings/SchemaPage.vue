<script setup lang="ts">
// A page of rows from the Rust schema: the level edited (SettingsScope), the page's explanation and
// the rows that are now elsewhere, a block per section, on «Schermi e immagine» the «Preset» cards
// and, on the computer, «Anteprima» beside.
import { computed, ref } from 'vue'
import ScreenPicks from '@/components/quick-menu/ScreenPicks.vue'
import SavesSettingsPage from '@/components/saves/SavesSettingsPage.vue'
import { SAVES_PAGE } from '@/components/shell/route'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { Banner } from '@/design-system/components/banner'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { uiMode } from '@/composables/useUiMode'
import { useI18n } from '@/i18n/typed'
import ElsewhereBlock from './ElsewhereBlock.vue'
import ScreensPreview from './ScreensPreview.vue'
import SectionRows from './SectionRows.vue'
import SettingsScope from './SettingsScope.vue'
import {
  anyStoredAt,
  ELSEWHERE,
  INTROS,
  NO_FILTER,
  pageNote,
  shownOn,
  type ShownSection,
} from './settingsPage'
import type { Subpage } from './settingsSubpages'
import { PRESETS_BEFORE, SCREENS, useScreenPresets } from './useScreenPresets'
import type { useSettingsScope } from './useSettingsScope'
import type { useSettingsValues } from './useSettingsValues'

const props = defineProps<{
  page: string
  searching: boolean
  oneColumn: boolean
  sections: ShownSection[]
  blockTitle: (sec: ShownSection) => string
  schema: SettingsSchema
  byKey: Map<string, SettingEntry>
  scopeBar: ReturnType<typeof useSettingsScope>
  store: ReturnType<typeof useSettingsValues>
  lit: SettingKey | null
}>()
const emit = defineEmits<{
  pick: [page: string]
  openSubpage: [Subpage]
  openPad: []
  openCloud: []
  openVideo: []
  choose: [SettingKey]
  edit: [SettingKey]
}>()
const onlyChanged = defineModel<boolean>('onlyChanged', { required: true })
const { t } = useI18n()

const intro = computed(() => INTROS.get(props.page))
/** «Altrove»: where this page's moved settings are now (a11-008, a11-048). */
const elsewhere = computed(() => ELSEWHERE.get(props.page))
/** The line of a page with one level (settingsPage's `pageNote`). */
const noteKey = computed(() =>
  pageNote(props.schema, props.page, shownOn(props.schema, props.page)),
)

const { picks, byHand, previewBeside, preview, applyPick } = useScreenPresets(
  {
    page: () => props.page,
    filtered: () => props.searching || onlyChanged.value,
    computer: () => !props.oneColumn && !uiMode.tv,
  },
  () => props.schema,
  computed(() => props.byKey),
  props.scopeBar,
  props.store,
)

/** The level edited has a value of its own on some page: «Ripristina tutte» is offered. */
const resettable = computed(() =>
  anyStoredAt(props.schema, props.store.values, props.scopeBar.effective.value),
)

const scopeRef = ref<InstanceType<typeof SettingsScope> | null>(null)
/** L2 / R2: the level before or after. */
defineExpose({ step: (dir: -1 | 1) => scopeRef.value?.step(dir) ?? false })
</script>

<template>
  <component
    :is="previewBeside ? ScreensPreview : 'div'"
    :class="!previewBeside && 'contents'"
    v-bind="previewBeside ? { preview } : {}"
  >
    <SettingsScope
      ref="scopeRef"
      v-model:only-changed="onlyChanged"
      :scope-bar="scopeBar"
      :level-notes="oneColumn"
      :filter="!NO_FILTER.has(page)"
      :page-note="noteKey ? t(noteKey) : undefined"
      :resettable="resettable"
      @reset-all="store.resetLevel"
    />
    <!-- r11 «BIOS e firmware»: the page's explanation, under the level. -->
    <Banner v-if="intro">{{ t(intro) }}</Banner>
    <ElsewhereBlock v-if="elsewhere?.top" :to="elsewhere" @pick="p => emit('pick', p)" />
    <!-- a11-037: «Tutti i salvataggi» and «Importa un salvataggio…» first. -->
    <SavesSettingsPage
      v-if="page === SAVES_PAGE"
      @open-all="emit('openSubpage', 'allSaves')"
      @open-import="emit('openSubpage', 'importSave')"
    />
    <template v-for="sec in sections" :key="`${sec.page}.${sec.id}`">
      <!-- «Schermi e immagine»: «Preset» before the effect, the quick menu's cards (a11-010). -->
      <LabelledBlock
        v-if="sec.page === SCREENS && sec.id === PRESETS_BEFORE && picks"
        :title="t('qm.picks.label')"
      >
        <FieldNote v-if="byHand">{{ t('settingsUi.presetByHand') }}</FieldNote>
        <ScreenPicks :picks="picks" no-title @pick="applyPick" />
      </LabelledBlock>
      <SectionRows
        :section="sec"
        :title="blockTitle(sec)"
        :one-column="oneColumn"
        :schema="schema"
        :by-key="byKey"
        :scope-bar="scopeBar"
        :store="store"
        :lit="lit"
        @open-pad="emit('openPad')"
        @open-cloud="emit('openCloud')"
        @open-video="emit('openVideo')"
        @choose="k => emit('choose', k)"
        @edit="k => emit('edit', k)"
      />
    </template>

    <ElsewhereBlock
      v-if="elsewhere && !elsewhere.top"
      :to="elsewhere"
      @pick="p => emit('pick', p)"
    />
    <EmptyState
      v-if="onlyChanged && sections.length === 0"
      :shape="EmptyStateShape.Compact"
      :title="t('settingsUi.emptyOnly')"
    />
  </component>
</template>
