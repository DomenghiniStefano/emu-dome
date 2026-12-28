<script setup lang="ts">
// «Cosa sincronizzare» (a10-008, a10-009): the sync's settings as this device has them at «Tutti i
// giochi», set here at once: the rows of Settings › Cloud «Cosa sincronizzare» (saves, quick
// saves, settings), under the page's title, and «Quando» (one row per moment, the catalogue's: the
// frame's two radios are the same choice drawn as one), straight from the catalogue (one schema,
// the settings' own rows); then EmuDome's folder on Google Drive (CloudFolderRow), which the frames
// do not draw. A change elsewhere (Settings, the quick menu) reads the rows again.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type CloudStatus,
  type SettingEntry,
  type SettingKey,
  type SettingsSchema,
  type SettingValue,
} from '@/emu'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import SettingRowView from '@/components/settings/SettingRow.vue'
import { useErrorSink } from '@/composables/useToasts'
import { GLOBAL, isShown, loadSchema, platformIncludes, showIfHolds } from '@/lib/settingsModel'
import CloudFolderRow from './CloudFolderRow.vue'
import { CLOUD_PAGE, useCloudSettingRows } from './useCloudSettingRows'
import { PANEL_BLOCKS } from './variants'

const props = defineProps<{ status: CloudStatus }>()
const emit = defineEmits<{
  changeFolder: []
  /** The settings' rows are drawn (or could not be read): the page can take its first focus. */
  ready: []
}>()
const { t } = useI18n()
const failWith = useErrorSink()

/** The page's two sections shown here (`catalog.rs`). */
const SECTIONS = ['what', 'when'] as const

const schema = ref<SettingsSchema | null>(null)
const { rows, load } = useCloudSettingRows(failWith)

onMounted(async () => {
  try {
    schema.value = await loadSchema()
  } catch (e) {
    failWith(e)
  }
  await load()
  emit('ready')
})

/** A section's entries this device shows, in the catalogue's order; an action (`cloud.sgames`, a
 * link to «Giochi su Google Drive») is left out. */
function sectionEntries(s: SettingsSchema, id: string): SettingEntry[] {
  const keys = s.sections.find(x => x.page === CLOUD_PAGE && x.id === id)?.keys ?? []
  return keys
    .map(k => s.entries.find(e => e.key === k))
    .filter(
      (e): e is SettingEntry =>
        e !== undefined &&
        e.kind.type !== 'action' &&
        isShown(e, s) &&
        platformIncludes(e.platform, s.device) &&
        showIfHolds(e, key => rows.value[key]?.value),
    )
}

const blocks = computed(() => {
  const s = schema.value
  return s ? SECTIONS.map(id => ({ id, entries: sectionEntries(s, id) })) : []
})

async function set(key: SettingKey, v: SettingValue) {
  try {
    await emu.settings.set(key, GLOBAL, v)
  } catch (e) {
    failWith(e)
  }
}
</script>

<template>
  <div :class="PANEL_BLOCKS">
    <template v-if="schema">
      <!-- «Cosa sincronizzare» is the page's own title: its block shows none. -->
      <LabelledBlock
        v-for="b in blocks"
        :key="b.id"
        :title="t(`cloud.what.${b.id}`)"
        :hide-title="b.id === 'what'"
      >
        <List>
          <SettingRowView
            v-for="e in b.entries"
            :key="e.key"
            :entry="e"
            :row="rows[e.key]"
            :schema="schema"
            level="global"
            :level-name="() => ''"
            :scoped="false"
            compact
            @set="v => set(e.key, v)"
          />
        </List>
      </LabelledBlock>
    </template>
    <LabelledBlock v-if="props.status.folder" :title="t('cloud.what.folder')">
      <CloudFolderRow
        :folder="props.status.folder"
        :opens-links="props.status.opensLinks"
        @change="emit('changeFolder')"
      />
    </LabelledBlock>
  </div>
</template>
