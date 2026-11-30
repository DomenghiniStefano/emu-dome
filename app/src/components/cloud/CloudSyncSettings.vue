<script setup lang="ts">
// The Cloud section's last part (#190): when the saves move by themselves, as the same rows as
// Settings › Cloud «Quando» at «Tutti i giochi» (the schema's section, the rows this device has),
// then the links to every sync setting and to «Come funziona». It closes the page, so a short list
// of games leaves no empty band on the phone (#183).
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleHelp, SlidersHorizontal } from '@lucide/vue'
import { emu, type SettingEntry, type SettingRow, type SettingsSchema } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Card, CardVariant } from '@/design-system/components/card'
import { Heading, HeadingVariant } from '@/design-system/components/heading'
import RowColumns from '@/components/settings/RowColumns.vue'
import SettingRowView from '@/components/settings/SettingRow.vue'
import { useGlobalSettings } from '@/components/controls/useGlobalSettings'
import { useShellJump } from '@/components/shell/useShellJump'
import { useErrorSink } from '@/composables/useToasts'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import { latest } from '@/lib/latest'
import { GLOBAL, isShown, loadSchema, platformIncludes, showIfHolds } from '@/lib/settingsModel'

const emit = defineEmits<{ how: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()
const settings = useGlobalSettings(failWith)
const jump = useShellJump()

/** The Settings page and section these rows are (`catalog.rs`). */
const PAGE = 'cloud'
const SECTION = 'when'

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

const entries = computed<SettingEntry[]>(() => {
  const s = schema.value
  if (!s) return []
  const keys = s.sections.find(x => x.page === PAGE && x.id === SECTION)?.keys ?? []
  return keys
    .map(k => s.entries.find(e => e.key === k))
    .filter((e): e is SettingEntry => e !== undefined)
    .filter(e => isShown(e, s) && platformIncludes(e.platform, s.device))
    .filter(e => showIfHolds(e, key => rows.value[key]?.value))
})
</script>

<template>
  <section class="flex flex-col gap-8">
    <Heading as="h2" :variant="HeadingVariant.Overline">{{ t('cloud.sync.title') }}</Heading>
    <Card v-if="schema && entries.length" :variant="CardVariant.List">
      <RowColumns>
        <SettingRowView
          v-for="e in entries"
          :key="e.key"
          :entry="e"
          :row="rows[e.key]"
          :schema="schema"
          level="global"
          :level-name="() => t('settingsUi.scope.global')"
          :scoped="false"
          @set="v => settings.set(e.key, v)"
          @reset="settings.reset(e.key)"
        />
      </RowColumns>
    </Card>
    <div class="flex flex-wrap items-center gap-x-16 gap-y-4">
      <Button
        v-if="jump"
        :variant="ButtonVariant.Link"
        :size="ButtonSize.Text"
        :icon="SlidersHorizontal"
        @click="jump('syncSettings')"
      >
        {{ t('cloud.links.settings') }}
      </Button>
      <Button
        :variant="ButtonVariant.Link"
        :size="ButtonSize.Text"
        :icon="CircleHelp"
        @click="emit('how')"
      >
        {{ t('cloud.links.how') }}
      </Button>
    </div>
  </section>
</template>
