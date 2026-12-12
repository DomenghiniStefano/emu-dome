// The Cloud section's «Sincronizza da solo» line: which moments move the saves by themselves,
// read from the rows of Settings › Cloud «Quando» as this device has them, in the catalogue's
// order. Pure: the component turns it into words.
import type { SettingKey } from '@/emu'

/** A row of the «Quando» section: its key and its value at «Tutti i giochi». */
export interface WhenRow {
  key: SettingKey
  value: unknown
}

/** A moment that is on; `option`: a choice's value (`cloud.speriod`'s «10min»). */
export interface SyncMoment {
  key: SettingKey
  option?: string
}

export interface SyncSummary {
  moments: SyncMoment[]
  /** The automatic copies wait for Wi-Fi (`cloud.swifi`). */
  wifiOnly: boolean
}

/** The key of the row that holds the copies back until Wi-Fi: a condition, not a moment. */
export const WIFI_KEY = 'cloud.swifi'
/** A choice's value for «never» (`cloud.speriod`'s «No»). */
const OFF = 'off'

/** `null` while a row is not read yet: unknown is not «never» (#408). */
export function syncSummary(rows: WhenRow[]): SyncSummary | null {
  if (rows.some(r => r.value === undefined)) return null
  const moments: SyncMoment[] = []
  let wifiOnly = false
  for (const r of rows) {
    if (r.key === WIFI_KEY) wifiOnly = r.value === true
    else if (r.value === true) moments.push({ key: r.key })
    else if (typeof r.value === 'string' && r.value !== OFF)
      moments.push({ key: r.key, option: r.value })
  }
  return { moments, wifiOnly }
}
