// The shell's sections, the roots of the Navigation (package DS.md §4 «Navigation»): Libreria,
// Notifiche, Impostazioni on the phone; Libreria and Impostazioni on the desktop and in TV, where
// the notifications are the bell's Popover (desktop) or nowhere (TV). The id is also the
// `shell.<id>` message key.
import type { Component } from 'vue'
import { Bell, Library, Settings } from '@lucide/vue'

export const SECTIONS = ['library', 'notifications', 'settings'] as const
export type Section = (typeof SECTIONS)[number]

/** The sections the Navigation shows: the phone's three, two elsewhere (`ed-nav--two`). */
export const navSections = (phone: boolean): readonly Section[] =>
  phone ? SECTIONS : SECTIONS.filter(s => s !== 'notifications')

/**
 * Notifiche is a root on the phone only: a window known not to be the phone's leaves it for the
 * Library. Unknown (the device not read yet, as at every remount after a game): nothing to say.
 */
export const leavesNotifications = (p: Place, phone: boolean, known: boolean): boolean =>
  known && !phone && p === 'notifications'

/**
 * Where the shell is: a section's root, or an inner page of Settings that the shell shows in
 * Settings' place: «Controller e tastiera» (`controls`), and the Saves and Cloud pages (`saves`,
 * `cloud`), no longer sections of their own (package SCHERMATE.md «00»).
 */
export type Place = Section | 'controls' | 'saves' | 'cloud'

/** The section a place belongs to: the one the Navigation shows as current, its parent. */
export const sectionOf = (p: Place): Section =>
  p === 'controls' || p === 'saves' || p === 'cloud' ? 'settings' : p

/** Each section's icon in the Navigation (the package's Lucide names). */
export const SECTION_ICONS: Record<Section, Component> = {
  library: Library,
  notifications: Bell,
  settings: Settings,
}
