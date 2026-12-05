// «Dimensione dell'interfaccia» (`general.uiscale`, Trello #240): how large the desktop interface
// is drawn. Decided in one place, pure: appearance.ts applies the number as the page's CSS `zoom`
// (the mechanism `a11y.textsize` already uses, so popovers, the game's layers and the headless
// checks all know it), composables/useUiMode.ts feeds it the setting, the window and the layout.
//
// - Automatica grows the interface with the window, so a large screen is filled with larger
//   content and not with empty space: 100% at 1280 CSS px wide, +25% every 640 px (125% at 1920,
//   150% at 2560, 200% at 3840 where it stops), in steps of 5%. A short window holds it back, so a
//   wide and low one never ends up with less than `MIN_HEIGHT` px of room. Never under 100%;
// - 100% / 125% / 150% fix it, whatever the window;
// - TV mode keeps its own scale (`tvScale`, lib/uiMode.ts) and the phone its touch density: both
//   are 100% here, the setting does not stack on them.
import type { SettingDevice } from '@/emu'

export const UI_SCALE_CHOICES = ['auto', '100', '125', '150'] as const
export type UiScaleChoice = (typeof UI_SCALE_CHOICES)[number]

/** The window width the interface is drawn for at 100%. */
export const SCALE_BASE_WIDTH = 1280
/** The growth per CSS px of width past the base: one more quarter every 640 px. */
const GROWTH_PER_PX = 0.25 / 640
/** The room (CSS px of height) a short window keeps whatever its width. */
export const MIN_HEIGHT = 640
/** The largest automatic scale (a 4K screen). */
export const MAX_SCALE = 2
/** Automatica moves in steps of this much, so a window being dragged does not reflow at every px. */
const STEP = 0.05

/** A `general.uiscale` value as a choice: anything unknown (or not read yet) is Automatica. */
export function uiScaleChoice(value: unknown): UiScaleChoice {
  return UI_SCALE_CHOICES.find(c => c === value) ?? 'auto'
}

/** The automatic scale of a window of `width` × `height` CSS px (as `window.innerWidth` says). */
export function autoScale(width: number, height: number): number {
  const byWidth = 1 + (width - SCALE_BASE_WIDTH) * GROWTH_PER_PX
  const byHeight = height / MIN_HEIGHT
  const raw = Math.min(byWidth, byHeight, MAX_SCALE)
  // Whole hundredths: 0.05 steps as a float (1.15 + 0.05 ...) are not exact.
  return Math.max(1, Math.round(Math.round(raw / STEP) * STEP * 100) / 100)
}

export interface ScaleInputs {
  choice: UiScaleChoice
  /** What the settings schema says this device is; null until it is read. */
  device: SettingDevice | null
  /** TV mode is on. */
  tv: boolean
  width: number
  height: number
}

/** The factor the desktop interface is drawn at now (1 = as designed). */
export function interfaceScale({ choice, device, tv, width, height }: ScaleInputs): number {
  if (tv || device !== 'desktop') return 1
  return choice === 'auto' ? autoScale(width, height) : Number(choice) / 100
}
