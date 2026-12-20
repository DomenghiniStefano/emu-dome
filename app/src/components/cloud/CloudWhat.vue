<script setup lang="ts">
// «Cosa sincronizzare» (#31, #190; frames r10-y03): the sync's settings as this device has them at
// «Tutti i giochi», set here at once: the rows of Settings › Cloud «Cosa sincronizzare» (saves,
// quick saves, settings) and «Quando» (one row per moment, the catalogue's: the frame's two radios
// are the same choice drawn as one), straight from the catalogue (one schema, the settings' own
// rows); then EmuDome's folder on Google Drive (CloudFolderRow), which the frames do not draw.
// A change elsewhere (Settings, the quick menu) reads the rows again.
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type CloudStatus,
  type SettingEntry,
  type SettingKey,
  type SettingRow,
  type SettingsSchema,
  type SettingValue,
} from '@/emu'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import SettingRowView from '@/components/settings/SettingRow.vue'
import { useErrorSink } from '@/composables/useToasts'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import { latest } from '@/lib/latest'
import { GLOBAL, isShown, loadSchema, platformIncludes, showIfHolds } from '@/lib/settingsModel'
import CloudFolderRow from './CloudFolderRow.vue'
import { PANEL_BLOCKS } from './variants'

const props = defineProps<{ status: CloudStatus }>()
const emit = defineEmits<{ changeFolder: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()

/** The Settings page the rows are read from, and its two sections shown here (`catalog.rs`). */
const PAGE = 'cloud'
const SECTIONS = ['what', 'when'] as const

const schema = ref<SettingsSchema | null>(null)
const rows = ref<Record<string, SettingRow>>({})
const loads = latest()

async function loadRows() {
  const fresh = loads.next()
  try {
    const page = await emu.settings.page(PAGE, GLOBAL)
    if (fresh()) rows.value = Object.fromEntries(page.map(r => [r.key, r]))
  } catch (e) {
    if (fresh()) failWith(e)
  }
}

onMounted(async () => {
  try {
    schema.value = await loadSchema()
  } catch (e) {
    failWith(e)
  }
  await loadRows()
})
useSettingsChanged(settingsUnder(`${PAGE}.`), () => void loadRows())

/** A section's entries this device shows, in the catalogue's order; an action (`cloud.sgames`, a
 * link to the «Giochi» tab itself) is left out. */
function sectionEntries(s: SettingsSchema, id: string): SettingEntry[] {
  const keys = s.sections.find(x => x.page === PAGE && x.id === id)?.keys ?? []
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
      <LabelledBlock v-for="b in blocks" :key="b.id" :title="t(`cloud.what.${b.id}`)">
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
