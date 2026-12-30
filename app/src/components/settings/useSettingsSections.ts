// The blocks of rows shown: the search's results, the page's own, and «Cartelle dei giochi»'s
// (drawn on its own page, #471). Which rows: settingsPage.ts.
import { computed, type Ref } from 'vue'
import type { SettingEntry, SettingsSchema, SettingsScope } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { keyWords, msg } from '@/lib/settingsModel'
import { drawnByPage } from './settingsSubpages'
import {
  aboutOtherConsoles,
  onFoldersPage,
  pageSections,
  RESULTS,
  searchSections,
  withScreenBlock,
  type EditLevel,
  type PageValues,
  type ShownSection,
} from './settingsPage'
import type { SettingsPlace } from './useSettingsPlace'

export function useSettingsSections(
  place: SettingsPlace,
  schema: Ref<SettingsSchema | null>,
  byKey: Ref<Map<string, SettingEntry>>,
  values: Record<string, PageValues>,
  scope: Ref<SettingsScope>,
  level: Ref<EditLevel>,
) {
  const { t, te } = useI18n()

  const sections = computed(() => {
    const s = schema.value
    if (!s) return []
    const words = (e: SettingEntry) =>
      `${t(msg.name(e.key))} ${t(msg.desc(e.key))} ${keyWords(
        e.key,
        k => te(k),
        k => t(k),
      )} ${e.key} ${e.synonyms.join(' ')}`
    if (place.searching.value)
      return searchSections(s, place.query.value, values, byKey.value, words)
    const onlyAt = place.onlyChanged.value ? level.value : null
    const console = 'console' in scope.value ? scope.value.console : null
    const own = pageSections(s, place.page.value, values, byKey.value, onlyAt).filter(
      sec =>
        !onFoldersPage(sec) && !drawnByPage(sec.page, sec.id) && !aboutOtherConsoles(sec, console),
    )
    return withScreenBlock(own, console)
  })
  /** «Cartelle dei giochi»'s block of rows («Ricerca», #471). */
  const folderSections = computed(() =>
    schema.value
      ? pageSections(schema.value, 'library', values, byKey.value, null).filter(onFoldersPage)
      : [],
  )
  /** A block's title: the results' is their page's name. */
  const blockTitle = (sec: ShownSection) =>
    sec.id === RESULTS ? t(msg.page(sec.page)) : t(msg.section(sec.page, sec.id))

  return { sections, folderSections, blockTitle }
}
