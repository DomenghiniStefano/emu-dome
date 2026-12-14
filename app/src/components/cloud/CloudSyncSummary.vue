<script setup lang="ts">
// The Cloud section's «Sincronizza da solo» (#31, #190): when the saves move by themselves, in one
// line read from the rows of Settings › Cloud «Quando» as this device has them («All'apertura,
// alla chiusura, ogni 10 min · solo con Wi-Fi»; none on: only «Sincronizza ora»), and «Modifica»,
// which opens those rows in Settings › Cloud. The page keeps the rows out: it says how things
// stand, the switches live with the other settings.
import { computed, onMounted, ref } from 'vue'
import { backendKey, useI18n } from '@/i18n/typed'
import { Clock, Pencil } from '@lucide/vue'
import { emu, type SettingKey, type SettingRow, type SettingsSchema } from '@/emu'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
import { useShellJump } from '@/components/shell/useShellJump'
import { useErrorSink } from '@/composables/useToasts'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import { latest } from '@/lib/latest'
import {
  GLOBAL,
  isShown,
  loadSchema,
  msg,
  platformIncludes,
  showIfHolds,
} from '@/lib/settingsModel'
import { syncSummary } from './syncSummary'

const { t, te } = useI18n()
const failWith = useErrorSink()
const jump = useShellJump()

/** The Settings page and section the line is read from (`catalog.rs`). */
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

/** The section's keys this device shows, in the catalogue's order. */
const keys = computed<SettingKey[]>(() => {
  const s = schema.value
  if (!s) return []
  const inSection = s.sections.find(x => x.page === PAGE && x.id === SECTION)?.keys ?? []
  return inSection.filter(k => {
    const e = s.entries.find(x => x.key === k)
    return (
      e !== undefined &&
      isShown(e, s) &&
      platformIncludes(e.platform, s.device) &&
      showIfHolds(e, key => rows.value[key]?.value)
    )
  })
})

/** A moment's words: its own short text (`cloud.sync.moment.<name>`), else the setting's name. */
function momentText(key: SettingKey, option?: string): string {
  const own = backendKey(`cloud.sync.moment.${key.slice(`${PAGE}.`.length)}`)
  if (!te(own)) return t(msg.name(key))
  return t(own, { every: option === undefined ? '' : t(msg.option(key, option)) })
}

const line = computed<string | null>(() => {
  if (!schema.value || keys.value.length === 0) return null
  const s = syncSummary(keys.value.map(key => ({ key, value: rows.value[key]?.value })))
  if (!s) return null
  if (s.moments.length === 0) return t('cloud.sync.never')
  const words = s.moments.map(m => momentText(m.key, m.option)).join(', ')
  const sentence = words.charAt(0).toUpperCase() + words.slice(1)
  return s.wifiOnly ? t('cloud.sync.wifiOnly', { moments: sentence }) : sentence
})
</script>

<template>
  <Card v-if="line" class="flex-row items-center gap-legacy-8">
    <Clock
      class="flex-none text-legacy-ink-muted"
      :size="18"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
      <span class="font-legacy-medium">{{ t('cloud.sync.auto') }}</span>
      <span class="text-legacy-caption text-legacy-ink-muted">{{ line }}</span>
    </div>
    <Button
      v-if="jump"
      class="flex-none"
      :size="ButtonSize.RowTool"
      :icon="Pencil"
      @click="jump('syncSettings')"
    >
      {{ t('cloud.sync.edit') }}
    </Button>
  </Card>
</template>
