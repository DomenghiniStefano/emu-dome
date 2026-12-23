/** The fill's width for `value` of `max`, kept inside the track. */
export const fillWidth = (value: number, max: number): string =>
  `${Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0))}%`
