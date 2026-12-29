// The «Anteprima» beside «Schermi e immagine» on the computer (a11-010, a11-046, a11-204,
// a11-208): what the values at the level edited look like, on the package's example picture (no
// game frame exists outside a game). Pure.
import type { ConsoleId, SettingKey, SettingValue } from '@/emu'
import crt from '@/components/settings/preview/fx-crt.png'
import lcdGrid from '@/components/settings/preview/fx-lcd-griglia.png'
import lcd from '@/components/settings/preview/fx-lcd.png'
import softPixels from '@/components/settings/preview/fx-morbidi.png'
import none from '@/components/settings/preview/fx-nessuno.png'
import crtCurved from '@/components/settings/preview/fx-tv-curva.png'
import { ScreenPickId, type ScreenPick } from '@/components/quick-menu/screenPicks'
import type { EditLevel } from './settingsPage'

/** The effects with a drawn picture; the user's own file has none (the plain one is shown). */
const EFFECTS = ['none', 'lcd', 'lcd_grid', 'crt', 'crt_curved', 'soft_pixels', 'file'] as const
export type PreviewEffect = (typeof EFFECTS)[number]

const PICTURES: Record<PreviewEffect, string> = {
  none,
  lcd,
  lcd_grid: lcdGrid,
  crt,
  crt_curved: crtCurved,
  soft_pixels: softPixels,
  file: none,
}

const SMOOTHINGS = ['none', 'light', 'soft'] as const
export type PreviewSmoothing = (typeof SMOOTHINGS)[number]

export interface PreviewInput {
  value: (key: SettingKey) => SettingValue | null
  /** The presets as their cards show them: the one on names the values. */
  picks: readonly ScreenPick[]
  /** The display method does not run effects («Compatibile»). */
  compat: boolean
  level: EditLevel
  /** The console level's console; null elsewhere. */
  console: ConsoleId | null
  /** The game level's game; null elsewhere. */
  game: string | null
}

export interface ScreensPreviewModel {
  picture: string
  effect: PreviewEffect
  smoothing: PreviewSmoothing
  integer: boolean
  /** The preset the values are, null when set by hand. */
  pick: ScreenPickId | null
  compat: boolean
  /** The console of the example; a DS or 3DS level also says the editor draws the layout. */
  example: ConsoleId
  twoScreens: boolean
  game: string | null
}

/** Null until the three values are read: nothing is drawn from a guess. */
export function screensPreview(c: PreviewInput): ScreensPreviewModel | null {
  const effect = EFFECTS.find(e => e === c.value('fx.fxpick'))
  const smoothing = SMOOTHINGS.find(s => s === c.value('video.filter'))
  const scale = c.value('video.scale')
  if (!effect || !smoothing || scale === null) return null
  const example = (c.level === 'console' ? c.console : null) ?? 'gba'
  // On «Compatibile» the stored effect does not run: neither its picture nor its preset.
  const compat = c.compat && effect !== 'none'
  return {
    picture: PICTURES[compat ? 'none' : effect],
    effect,
    smoothing,
    integer: scale === 'integer',
    pick: compat
      ? smoothing === 'soft'
        ? ScreenPickId.Soft
        : ScreenPickId.Sharp
      : (c.picks.find(p => p.on)?.id ?? null),
    compat,
    example,
    twoScreens: example === 'nds' || example === '3ds',
    game: c.level === 'game' ? c.game : null,
  }
}
