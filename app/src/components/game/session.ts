// Pure decisions of the game session that App.vue's composables act on (no Vue, no bridge).
import type { ConsoleId, GameInfo, SettingValue, Speed, Stats, VideoMode } from '@/emu'
import { modeSpeeds } from '@/components/quick-menu/speedChoices'

/** With no native video underneath, the webview paints the background itself. */
export function pageBackground(mode: VideoMode): string {
  return mode === 'native' ? 'transparent' : 'var(--bg)'
}

/** The HUD's speed chip: shown while not at 1× (fast forward held, max, or another factor). */
export function speedShown(turboHeld: boolean, speed: Speed): boolean {
  return turboHeld || speed.kind === 'max' || (speed.kind === 'factor' && speed.value !== 1)
}

/** Under this share of the speed asked, the HUD names the speed the game reaches instead. */
export const REACHED_SHARE = 0.85

/**
 * The speed the HUD's chip names (#256): the one asked, unless the game, measured at that very
 * speed (`Stats.measuredSpeed`, Rust's), stays well under it (a 3DS at 4× on a phone reaching
 * about 1×): then the speed it reaches, to a tenth. Max names itself.
 */
export function hudSpeed(
  asked: Speed,
  stats: Pick<Stats, 'speed' | 'measuredSpeed'> | null,
): Speed {
  const reached = stats?.measuredSpeed
  if (asked.kind !== 'factor' || reached == null || !stats?.speed) return asked
  if (stats.speed.kind !== 'factor' || stats.speed.value !== asked.value) return asked
  if (reached >= asked.value * REACHED_SHARE) return asked
  return { kind: 'factor', value: Math.round(reached * 10) / 10 }
}

/** The speed to write over the game (the HUD, the touch menu key); null: nothing to say. */
export function shownSpeed(
  turboHeld: boolean,
  speed: Speed,
  ffSpeed: Speed,
  stats: Pick<Stats, 'speed' | 'measuredSpeed'> | null,
): Speed | null {
  return speedShown(turboHeld, speed) ? hudSpeed(turboHeld ? ffSpeed : speed, stats) : null
}

/** The open game's settings the shell itself shows or applies (read at the session level: the
 * value in effect). Fast forward and rewind themselves run in Rust (the keys and the controllers). */
export interface GameSettings {
  /** `speed.ffval`, shown on the HUD while fast forward is held. */
  ffSpeed: Speed
  /** `speed.rew`: rewind is on (the toolbar offers «Riavvolgi»). */
  rewind: boolean
  /** `saves.undo`: «Annulla il caricamento». */
  undoAllowed: boolean
  /** `a11y.cblind`: the colour correction on the game. */
  colourBlind: string
  /** `video.filter`: how the webview canvas smooths the game (the native renderer reads it in
   * Rust). */
  smoothing: string
  /** `video.fps`: the FPS counter is on when the game opens (F9 / L3 + X change it for the session). */
  fpsCounter: boolean
  /** `pad.gyro` is the mouse: its movement over the game is the tilt (`useMouseTilt`). */
  mouseTilt: boolean
}

/** The catalogue pages those keys are on (`video.filter` is on «Schermi e immagine», `screens`). */
export const GAME_SETTING_PAGES = ['speed', 'saves', 'a11y', 'video', 'screens', 'pad'] as const

export function gameSettingsFrom(
  rows: { key: string; value: SettingValue | null }[],
): GameSettings {
  const of = (key: string) => rows.find(r => r.key === key)?.value
  return {
    // The quick menu's reading of the speed options, the same one its «Veloce» uses.
    ffSpeed: modeSpeeds(of('speed.ffval'), of('speed.slow')).ff,
    rewind: of('speed.rew') === true,
    undoAllowed: of('saves.undo') !== false,
    colourBlind: String(of('a11y.cblind') ?? 'none'),
    smoothing: String(of('video.filter') ?? 'light'),
    fpsCounter: of('video.fps') === true,
    mouseTilt: of('pad.gyro') === 'mouse',
  }
}

/** E11: what the crash dialog says and «Copia i dettagli» copies. */
export function crashReport(
  game: GameInfo,
  stats: Stats | null,
  now: Date,
): { console: ConsoleId; at: number | null; detail: string } {
  return {
    console: game.consoleId,
    at: stats?.autoSavedAt ?? null,
    detail: [
      `${game.title} · ${game.core}`,
      `frames ${stats?.frames ?? 0} · ${stats ? stats.emuFps.toFixed(1) : '0'} / ${stats?.targetFps ?? 0} FPS`,
      now.toISOString(),
    ].join('\n'),
  }
}
