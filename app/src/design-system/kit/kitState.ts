// What the Kit page shows its sections in: the theme, the accent and the density chosen at its top
// (KitPage.vue provides it, a section injects it to work out values again when they change).
import { inject, provide, type InjectionKey } from 'vue'
import type { AccentId } from '@/design-system/lib/accent'

export const KitTheme = { Dark: 'dark', Black: 'black', Light: 'light' } as const
export type KitTheme = (typeof KitTheme)[keyof typeof KitTheme]

export const KitDensity = { Desktop: 'desktop', Touch: 'touch', Tv: 'tv' } as const
export type KitDensity = (typeof KitDensity)[keyof typeof KitDensity]

/** The phone on its side: the touch density with only the samples a card draws for the landscape
 * phone (AppShell's rail, the Dialog's landscape sheet, the Snackbar's host). */
export const KitOrientation = { Portrait: 'portrait', Landscape: 'landscape' } as const
export type KitOrientation = (typeof KitOrientation)[keyof typeof KitOrientation]

export interface KitState {
  theme: KitTheme
  accent: AccentId
  density: KitDensity
  orientation: KitOrientation
  /** «Riduci la trasparenza» / «Riduci le animazioni»: the app's own switches (appearance.ts),
   * `data-transp` / `data-motion` on <html>. */
  reduceTransparency: boolean
  reduceMotion: boolean
}

/** A touch sample drawn for the upright phone only: hidden when the page shows the phone on its
 * side, which keeps only the landscape samples (the upright choice still shows every touch sample,
 * as the Kit's cards do). */
export const upright = (kit: KitState) => kit.orientation === KitOrientation.Portrait

const KEY: InjectionKey<KitState> = Symbol('kit')

export const provideKit = (state: KitState) => provide(KEY, state)

export function useKit(): KitState {
  const state = inject(KEY)
  if (!state) throw new Error('useKit outside the Kit page')
  return state
}
