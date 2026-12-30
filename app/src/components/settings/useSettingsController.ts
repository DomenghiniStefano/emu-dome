// The controller in Settings: ▶ from a category into its page, ↓ kept out of the SideNav, TV's
// ◀ ▶ changing a row in place, L2 / R2 changing the level and B going back one place.
import { nextTick, type Ref } from 'vue'
import { uiMode } from '@/composables/useUiMode'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { lockReason, notYetWired } from '@/lib/settingsModel'
import { focusInitial, focusToward, ownsArrow, useNavSection } from '@/nav'
import { rowValue } from './settingRowModel'
import { SettingsPane } from './settingsPane'
import { OVERVIEW } from './settingsPage'
import { tvStep } from './tvStep'
import type { SettingsPlace } from './useSettingsPlace'
import type { useSettingsScope } from './useSettingsScope'
import type { useSettingsValues } from './useSettingsValues'

export function useSettingsController(
  place: SettingsPlace,
  settings: {
    schema: Ref<SettingsSchema | null>
    byKey: Ref<Map<string, SettingEntry>>
    scopeBar: ReturnType<typeof useSettingsScope>
    store: ReturnType<typeof useSettingsValues>
    schemaPage: Ref<boolean>
  },
  to: {
    stepLevel: (dir: -1 | 1) => boolean
    backToResults: () => boolean
    closeSearch: () => void
    backFromPage: () => void
    hasParent: () => boolean
  },
) {
  const { root, pageColumn } = place
  const { schema, byKey, scopeBar, store, schemaPage } = settings

  /** Into the page from its category: at its first row that takes the focus (a hosted page with no
   * setting rows, at its first control): never the shell's search above, never a row far down the
   * page because the category sits low. */
  function enterPage(): boolean {
    const column = pageColumn.value
    if (!column) return false
    // The page's first row: a setting's, or one the page draws itself (`data-page-row`,
    // Salvataggi's «Tutti i salvataggi»), past the ScopeBar.
    const rows = '[data-setting-key], [data-page-row]'
    for (const row of column.querySelectorAll<HTMLElement>(rows)) {
      focusInitial(row)
      if (row.contains(document.activeElement)) return true
    }
    focusInitial(column)
    return column.contains(document.activeElement)
  }

  /** TV: ◀ ▶ on a switch or a short list change it in place, as on the TV's rows before (#30). */
  function own(action: string): boolean {
    // From a category: ▶ enters the page shown; Start («Vai alla pagina», a11-003) the focused
    // category's page.
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('[data-slot="ed-sidenav"]')) {
      if (action === 'right') return enterPage()
      if (action === 'start') {
        active.click()
        void nextTick(enterPage)
        return true
      }
    }
    // ↓ in the page never lands in the SideNav: from a row in a box of its own (the presets' cards)
    // the nearest below could be one of its categories; at the page's end it stays there. The rest
    // of Settings stays in reach (a page's foot moved out of the column, «Elimina N» of «Spazio» on
    // the phone). A grid moving its own focus (Licenze, Novità) and an element owning ↓ keep the
    // step.
    if (
      action === 'down' &&
      active instanceof HTMLElement &&
      pageColumn.value?.contains(active) &&
      root.value &&
      !active.closest('[data-nav-grid]') &&
      !ownsArrow(active, 'down')
    ) {
      focusToward(active, 'down', root.value, root.value.querySelector('[data-slot="ed-sidenav"]'))
      return true
    }
    if (!uiMode.tv || (action !== 'left' && action !== 'right')) return false
    // The range of Lento and Veloce steps its own knobs.
    if (active instanceof Element && active.closest('[data-slot="ed-speed"]')) return false
    // Only this section's own rows: a hosted page («Controller e tastiera», «Spazio») writes its
    // rows itself, at its own level.
    if (!(place.searching.value || schemaPage.value || place.page.value === OVERVIEW)) return false
    const el = document.activeElement?.closest<HTMLElement>('[data-setting-key]')
    const e = el ? byKey.value.get(el.dataset.settingKey as SettingKey) : undefined
    const s = schema.value
    if (!e || !s) return false
    const scope = scopeBar.scope.value
    const console = 'console' in scope ? scope.console : null
    if (lockReason(e, s, scopeBar.effective.value, console) || notYetWired(e)) return false
    const next = tvStep(
      e,
      rowValue(e, store.values[e.page]?.[e.key]),
      action === 'left' ? -1 : 1,
      console,
    )
    if (next === null) return false
    void store.set(e.key, next)
    return true
  }

  useNavSection(root, {
    level: to.stepLevel,
    own,
    back: () => {
      // A page opened from a search result: back to the results.
      if (to.backToResults()) return
      // The phone's search closes; on a page it goes back to the list; anywhere else the shell's.
      if (place.pane.value === SettingsPane.Search) return to.closeSearch()
      if (place.pane.value === SettingsPane.Page) return to.backFromPage()
      // The desk on a page of «Avanzate»: back to «Avanzate», as its way back (a11-104).
      if (!uiMode.tv && to.hasParent() && !place.searching.value) {
        to.backFromPage()
        return
      }
      // TV, from the page: back to its category.
      const active = document.activeElement
      if (uiMode.tv && active && pageColumn.value?.contains(active)) return place.focusCategory()
      return false
    },
  })
}
