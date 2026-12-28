// «Preset» in «Schermi e immagine» (frame a06-019): each sets image size, smoothing and the screen
// effect together, for the open game.
import type { MessageKey } from '@/i18n/typed'
import type { SettingKey, SettingValue } from '@/emu'

export const ScreenPickId = {
  Sharp: 'sharp',
  Soft: 'soft',
  Lcd: 'lcd',
  Crt: 'crt',
} as const
export type ScreenPickId = (typeof ScreenPickId)[keyof typeof ScreenPickId]

/** The values each pick sets, by setting key. */
export const SCREEN_PICKS: Record<ScreenPickId, Partial<Record<SettingKey, string>>> = {
  [ScreenPickId.Sharp]: { 'video.scale': 'integer', 'video.filter': 'none', 'fx.fxpick': 'none' },
  [ScreenPickId.Soft]: { 'video.scale': 'fit', 'video.filter': 'soft', 'fx.fxpick': 'soft_pixels' },
  [ScreenPickId.Lcd]: { 'video.scale': 'integer', 'video.filter': 'none', 'fx.fxpick': 'lcd' },
  [ScreenPickId.Crt]: { 'video.scale': 'fit', 'video.filter': 'none', 'fx.fxpick': 'crt' },
}

export interface ScreenPick {
  id: ScreenPickId
  /** i18n key of its label. */
  label: MessageKey
  /** i18n key of its description («Senza effetti, pixel nitidi»). */
  text: MessageKey
  /** Every value it sets is the current one. */
  on: boolean
  /**
   * It changes no setting that is locked here: on the Compatible method the effects cannot
   * change, so only a pick that keeps the effect as it is can be used (its card says why).
   */
  available: boolean
  /** Why it is unavailable: the lock of the first setting it would change. */
  why: MessageKey | null
}

export interface ScreenPickInput {
  value: (key: SettingKey) => SettingValue | null
  /** Why the setting cannot change here (`lockReason`, or held), null when it can. */
  locked: (key: SettingKey) => MessageKey | null
}

/** The picks as the bar shows them. */
export function screenPicks(c: ScreenPickInput): ScreenPick[] {
  return Object.values(ScreenPickId).map(id => {
    const same = changesOf(id).map(([key, v]) => ({
      key,
      same: c.value(key) === v,
    }))
    const why = same.map(s => (s.same ? null : c.locked(s.key))).find(r => r !== null) ?? null
    return {
      id,
      label: `qm.picks.${id}`,
      text: `qm.picks.text.${id}`,
      on: same.every(s => s.same),
      available: why === null,
      why,
    }
  })
}

/** The changes a pick makes: only the values that differ from the current ones. */
export function pickChanges(
  id: ScreenPickId,
  value: (key: SettingKey) => SettingValue | null,
): [SettingKey, string][] {
  return changesOf(id).filter(([key, v]) => value(key) !== v)
}

/** Every value a pick sets, by its setting. */
const changesOf = (id: ScreenPickId) => Object.entries(SCREEN_PICKS[id]) as [SettingKey, string][]
