// Which icons Android's system bars need over the ground the interface draws under them (the
// bars are transparent, MainActivity's `enableEdgeToEdge`): dark icons over a light ground, light
// icons over a dark one. The startup splash is graphite in every theme; after it the app's theme
// decides (Chiaro light, Scuro and Nero dark), and without a theme yet the page keeps the dark
// tokens of :root. `lib/theme.ts` sends the answer; over a game the bars are hidden.
import type { Theme } from '@/generated/app/Theme'

/** Whether the bars want dark icons (`emu.setLightBars(true)`): only Chiaro, once the splash is gone. */
export function lightBars(theme: Theme | undefined, splash: boolean): boolean {
  return !splash && theme === 'light'
}
