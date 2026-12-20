// The Settings' categories as the SideNav (desk, TV) and the phone's list page show them
// (Screens r11-t01-impostazioni-d / -p): «In primo piano» first, on its own; then the schema's
// groups with their pages, «Spazio» after «Libreria» (a page of its own, not of the schema, #29).
// A page with no row on this device is left out (the touch controls on a computer); a page whose
// every row is still to come says «Prossimamente». Pure: the words are the caller's.
import type { SettingsSchema } from '@/emu'
import { notYetWired, platformIncludes } from '@/lib/settingsModel'
import { OVERVIEW, shownOn } from './settingsPage'

/** «Spazio» (`saves.space`'s page, storage/StoragePage.vue): a category, not a schema page. */
export const SPACE = 'space'
/** «Controller e tastiera»: the schema's `pad` page, drawn by components/controls (card 22). */
export const PAD = 'pad'

/** A category: a schema page, «In primo piano» or «Spazio». */
export interface NavPage {
  id: string
  /** Every row of the page is still to come. */
  soon: boolean
}
/** A group of categories; `id` null for «In primo piano», which has no title. */
export interface NavGroup {
  id: string | null
  pages: NavPage[]
}

export function navGroups(schema: SettingsSchema): NavGroup[] {
  const page = (id: string): NavPage | null => {
    const rows = shownOn(schema, id).filter(e => platformIncludes(e.platform, schema.device))
    if (rows.length === 0) return null
    return { id, soon: rows.every(notYetWired) }
  }
  const groups: NavGroup[] = [{ id: null, pages: [{ id: OVERVIEW, soon: false }] }]
  for (const g of schema.groups) {
    const pages: NavPage[] = []
    for (const id of g.pages) {
      const p = page(id)
      if (p) pages.push(p)
      if (id === 'library') pages.push({ id: SPACE, soon: false })
    }
    if (pages.length) groups.push({ id: g.id, pages })
  }
  return groups
}
