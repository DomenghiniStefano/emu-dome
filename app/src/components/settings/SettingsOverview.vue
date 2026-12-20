<script setup lang="ts">
// «In primo piano» (Screens r11 «Impostazioni»): «Usate più spesso», the entries flagged
// `mostUsed` in the schema, as rows at «Tutti i giochi» with the page they are on (a cards choice
// does not fit a row: its current option, a ListItem to its page); «Modificate di recente»
// (`settings_recent`, newest first): one at «Tutti i giochi» its full row, one for a console or a
// game a line that opens its page at that level.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type {
  SettingEntry,
  SettingKey,
  SettingLevel,
  SettingRecent,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { changedWhenLabel } from '@/i18n/labels'
import { isShown, msg } from '@/lib/settingsModel'
import SettingRowView from './SettingRow.vue'
import { jumpPlace } from './rowJumps'
import type { PageValues } from './settingsPage'

const props = defineProps<{
  schema: SettingsSchema
  values: Record<string, PageValues>
  recent: SettingRecent[]
  levelName: (level: SettingLevel) => string
}>()
const emit = defineEmits<{
  pick: [page: string]
  openRecent: [SettingRecent]
  set: [key: SettingKey, value: SettingValue]
  reset: [key: SettingKey]
}>()
const { t } = useI18n()

const mostUsed = computed(() =>
  props.schema.entries.filter(e => e.mostUsed && isShown(e, props.schema)),
)
const isCards = (e: SettingEntry) => e.kind.type === 'choice' && e.kind.style === 'cards'
const storedValue = (e: SettingEntry) => props.values[e.page]?.[e.key]?.value

/** The current option of a cards entry («Effetto schermo»). */
function optionText(e: SettingEntry): string {
  const v = storedValue(e) ?? e.default
  return typeof v === 'string' ? t(msg.option(e.key, v)) : ''
}

/** The entry of a recent change shown as its full row: made at «Tutti i giochi», with a control
 * that changes it here (not a row that leads elsewhere: an editor, a file, a jump). */
function rowOf(r: SettingRecent): SettingEntry | undefined {
  const e = entryOf(r)
  const inPlace = ['toggle', 'choice', 'slider', 'dateTime', 'text', 'colour', 'multi']
  return r.level === 'global' && e && inPlace.includes(e.kind.type) && !jumpPlace(e) ? e : undefined
}
const entryOf = (r: SettingRecent) => props.schema.entries.find(x => x.key === r.key)

/** «Video · Giochi Game Boy Advance · ieri»: a change made for a console or a game, its page, the
 * level it was made at, then when. */
function recentLine(r: SettingRecent): string {
  const e = entryOf(r)
  if (!e) return ''
  const parts = [t(msg.page(e.page))]
  if (r.level === 'console' && r.console)
    parts.push(t('settingsUi.scope.console', { console: t(`console.${r.console}`) }))
  else if (r.level === 'game') parts.push(t('controls.levelGame'))
  parts.push(changedWhenLabel(r.at))
  return parts.join(' · ')
}
</script>

<template>
  <LabelledBlock
    :title="t('settingsUi.overview.mostUsed')"
    :aside="t('settingsUi.overview.mostUsedNote')"
  >
    <List>
      <template v-for="e in mostUsed" :key="e.key">
        <ListItem
          v-if="isCards(e)"
          :title="t(msg.name(e.key))"
          :sub="t(msg.page(e.page))"
          :value="optionText(e)"
          :trail="ListItemTrail.Page"
          @click="emit('pick', e.page)"
        />
        <SettingRowView
          v-else
          :entry="e"
          :row="values[e.page]?.[e.key]"
          :schema="schema"
          level="global"
          :level-name="levelName"
          :scoped="false"
          compact
          :sub="t(msg.page(e.page))"
          @set="v => emit('set', e.key, v)"
          @reset="emit('reset', e.key)"
        />
      </template>
    </List>
  </LabelledBlock>

  <!-- r11 «Impostazioni» -d: a change at «Tutti i giochi» is its full row, changed in place
       («Modificato», «Ripristina»), the page as its description; a change made for a console or a
       game keeps its line (page · level · when) and opens its page at that level, since the
       values here are «Tutti i giochi»'s. -->
  <LabelledBlock v-if="recent.length" :title="t('settingsUi.overview.recent')">
    <List>
      <template v-for="r in recent" :key="`${r.key}.${r.level}.${r.console ?? ''}.${r.game ?? ''}`">
        <SettingRowView
          v-if="rowOf(r)"
          :entry="rowOf(r)!"
          :row="values[rowOf(r)!.page]?.[r.key]"
          :schema="schema"
          level="global"
          :level-name="levelName"
          :scoped="false"
          :sub="t(msg.page(rowOf(r)!.page))"
          @set="v => emit('set', r.key, v)"
          @reset="emit('reset', r.key)"
        />
        <ListItem
          v-else
          :title="t(msg.name(r.key))"
          :sub="recentLine(r)"
          :trail="ListItemTrail.Page"
          @click="emit('openRecent', r)"
        />
      </template>
    </List>
  </LabelledBlock>
</template>
