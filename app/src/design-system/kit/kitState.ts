// What the Kit page shows its sections in: the theme, the accent and the density chosen at its top
// (KitPage.vue provides it, a section injects it to work out values again when they change).
import { inject, provide, type InjectionKey } from 'vue'
import type { AccentId } from '@/design-system/lib/accent'

export const KitTheme = { Dark: 'dark', Black: 'black', Light: 'light' } as const
export type KitTheme = (typeof KitTheme)[keyof typeof KitTheme]

export const KitDensity = { Desktop: 'desktop', Touch: 'touch', Tv: 'tv' } as const
export type KitDensity = (typeof KitDensity)[keyof typeof KitDensity]

export interface KitState {
  theme: KitTheme
  accent: AccentId
  density: KitDensity
}

const KEY: InjectionKey<KitState> = Symbol('kit')

export const provideKit = (state: KitState) => provide(KEY, state)

export function useKit(): KitState {
  const state = inject(KEY)
  if (!state) throw new Error('useKit outside the Kit page')
  return state
}
