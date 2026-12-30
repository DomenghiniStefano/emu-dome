// The categories (the SideNav's groups, the phone's list) with their changed counts, the folded
// group's row the page opens from, and the page's title and lead.
import { computed, type Ref } from 'vue'
import { CLOUD_PAGE } from '@/components/shell/route'
import type { SettingsSchema } from '@/emu'
import type { SideNavGroup } from '@/design-system/components/sidenav'
import { useDsTexts } from '@/design-system/lib/texts'
import { useI18n } from '@/i18n/typed'
import { msg } from '@/lib/settingsModel'
import { changedCount, OVERVIEW, type EditLevel, type PageValues } from './settingsPage'
import { foldedParent, foldedRow, navGroups, PAD, SPACE, type NavPage } from './settingsNav'
import { useCloudNavLine } from './useCloudNavLine'
import type { SettingsPlace } from './useSettingsPlace'

export function useSettingsCategories(
  place: SettingsPlace,
  schema: Ref<SettingsSchema | null>,
  values: Record<string, PageValues>,
  level: Ref<EditLevel>,
  hasSubpage: () => boolean,
) {
  const { t } = useI18n()
  const texts = useDsTexts()
  const cloudLine = useCloudNavLine()
  const { page } = place

  const groups = computed(() => (schema.value ? navGroups(schema.value) : []))
  /** «Avanzate» (T14, a folded group's row) open: its page lists its pages (a11-103, a11-104). */
  const folded = computed(() => foldedRow(groups.value, page.value))
  /** The folded row the page opens from: lit in the column, and where Back leads (a11-104). */
  const parent = computed(() => foldedParent(groups.value, page.value))

  const changedOn = (p: string): number => {
    const s = schema.value
    if (!s) return 0
    const row = foldedRow(groups.value, p)
    if (row) return (row.pages ?? []).reduce((n, c) => n + changedOn(c.id), 0)
    return changedCount(s, p, values[p], level.value)
  }
  function pageLabel(p: NavPage): string {
    if (p.id === OVERVIEW) return t('settingsUi.overview.name')
    if (p.id === SPACE) return t('storage.page.title')
    // A folded group's row («Avanzate») is named by its group.
    if (p.pages) return t(msg.group(p.id))
    return t(msg.page(p.id))
  }
  // TV as the desk: Cloud and «Impostazioni più usate» on top, opened there (package a11-003).
  const sideGroups = computed<SideNavGroup[]>(() =>
    groups.value.map(g => ({
      id: g.id ?? OVERVIEW,
      label: g.id ? t(msg.group(g.id)) : undefined,
      items: g.pages.map(p => ({
        id: p.id,
        label: pageLabel(p),
        sub: p.soon ? texts.value.bindSoon : p.id === CLOUD_PAGE ? cloudLine.value : undefined,
        count: changedOn(p.id) || undefined,
      })),
    })),
  )

  /** A page of rows from the schema (not «Impostazioni più usate», «Controller e tastiera»,
   * «Spazio» or «Avanzate»). */
  const schemaPage = computed(
    () =>
      page.value !== OVERVIEW &&
      page.value !== PAD &&
      page.value !== SPACE &&
      // Cloud's page and the pages under Salvataggi and Cloud are #497's, writing their own rows.
      page.value !== CLOUD_PAGE &&
      !hasSubpage() &&
      !folded.value,
  )

  /** The page's title and lead: the search's, «Impostazioni più usate»'s or the schema page's. */
  const pageTitle = computed(() =>
    place.searching.value
      ? t('settingsUi.resultsTitle', { query: place.query.value.trim() })
      : page.value === OVERVIEW
        ? t('settingsUi.overview.name')
        : folded.value
          ? t(msg.group(page.value))
          : t(msg.page(page.value)),
  )
  const pageLead = computed(() =>
    place.searching.value
      ? undefined
      : page.value === OVERVIEW
        ? t('settingsUi.overview.lead')
        : schemaPage.value
          ? t(msg.summary(page.value))
          : undefined,
  )

  return {
    groups,
    sideGroups,
    folded,
    parent,
    changedOn,
    pageLabel,
    cloudLine,
    schemaPage,
    pageTitle,
    pageLead,
  }
}
