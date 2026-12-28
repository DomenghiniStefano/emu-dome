// The Settings' categories as the SideNav (desk, TV) and the phone's list page show them: the
// schema's tree (Ridisegno 2 · 11, SCHERMATE.md «11 · Impostazioni»). Its untitled first group
// (Cloud) with «Impostazioni più usate» after it, then the titled groups with their pages,
// «Spazio» after «Libreria» (a page of its own, not of the schema, #29); a folded group («Avanzate»)
// is one row at the end of the group before it, holding its pages.
// A page with no row on this device is left out (the touch controls on a computer); a page whose
// every row is still to come says «Prossimamente». Pure: the words are the caller's.
import type { SettingsSchema } from '@/emu'
import { notYetWired, platformIncludes } from '@/lib/settingsModel'
import { OVERVIEW, shownOn } from './settingsPage'

/** «Spazio» (`saves.space`'s page, storage/StoragePage.vue): a category, not a schema page. */
export const SPACE = 'space'
/** «Controller e tastiera»: the schema's `pad` page, drawn by components/controls (card 22). */
export const PAD = 'pad'

/** A category: a schema page, «Impostazioni più usate», «Spazio» or a folded group's row. */
export interface NavPage {
  id: string
  /** Every row of the page is still to come. */
  soon: boolean
  /** A folded group's row («Avanzate»): its pages, listed on its own page. */
  pages?: NavPage[]
}
/** A group of categories; `id` null for the untitled first one. */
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
  const groups: NavGroup[] = []
  for (const g of schema.groups) {
    const pages: NavPage[] = []
    for (const id of g.pages) {
      const p = page(id)
      if (p) pages.push(p)
      if (id === 'library') pages.push({ id: SPACE, soon: false })
    }
    if (g.untitled) pages.push({ id: OVERVIEW, soon: false })
    if (g.folded) {
      // One row at the end of the group before it; «Prossimamente» only when all of it is.
      if (pages.length)
        groups.at(-1)?.pages.push({ id: g.id, soon: pages.every(p => p.soon), pages })
    } else if (pages.length) groups.push({ id: g.untitled ? null : g.id, pages })
  }
  return groups
}

/** The folded row `id` is, if it is one («Avanzate»): its page lists its pages. */
export function foldedRow(groups: NavGroup[], id: string): NavPage | null {
  for (const g of groups) for (const p of g.pages) if (p.pages && p.id === id) return p
  return null
}

/** The folded row holding `page`, if `page` opens from one («Motore di emulazione» → «Avanzate»):
 * its category stays lit while the page shows, and Back leads to it. */
export function foldedParent(groups: NavGroup[], page: string): NavPage | null {
  for (const g of groups) for (const p of g.pages) if (p.pages?.some(c => c.id === page)) return p
  return null
}
