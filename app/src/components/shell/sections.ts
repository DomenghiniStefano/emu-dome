// The shell's sections (Kit «Navigation»: Libreria, Salvataggi, Cloud, Impostazioni), in the
// Navigation's order on every density. The id is also the `shell.<id>` message key.
import type { Component } from 'vue'
import { Cloud, Library, Save, Settings } from '@lucide/vue'

export const SECTIONS = ['library', 'saves', 'cloud', 'settings'] as const
export type Section = (typeof SECTIONS)[number]

/**
 * Where the shell is: a section, or «Controller e tastiera» (`controls`), a page of Settings
 * (Settings › Controller e tastiera) that the shell shows in Settings' place.
 */
export type Place = Section | 'controls'

/** The section a place belongs to: the one the Navigation shows as current. */
export const sectionOf = (p: Place): Section => (p === 'controls' ? 'settings' : p)

/** Each section's icon in the Navigation (the Kit's Lucide names). */
export const SECTION_ICONS: Record<Section, Component> = {
  library: Library,
  saves: Save,
  cloud: Cloud,
  settings: Settings,
}
