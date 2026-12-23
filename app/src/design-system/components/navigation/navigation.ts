/**
 * The section `dir` steps from `current` along `ids`: L / R never wrap around, so null at either
 * end (and with no current section).
 */
export function sectionStep(ids: string[], current: string | null, dir: -1 | 1): string | null {
  const at = current === null ? -1 : ids.indexOf(current)
  if (at < 0) return null
  return ids[at + dir] ?? null
}

/** The one item the Tab key stops at: the last one focused, else the current one, else the first. */
export function tabStop(
  ids: string[],
  focused: string | null,
  current: string | null,
): string | null {
  for (const id of [focused, current]) if (id !== null && ids.includes(id)) return id
  return ids[0] ?? null
}
