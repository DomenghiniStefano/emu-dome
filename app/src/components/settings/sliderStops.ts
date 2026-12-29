// A slider that offers only some values (`SettingKind` slider's `values`, ascending: the DS clock's
// day offsets, a11-015) moves over their positions.

/** The position of the offered value nearest `v`, a tie going to the one nearer zero, as the core
 * rounds it (`nearest` in core_values.rs): a value stored between them shows the one the game gets. */
export function nearestStop(values: readonly number[], v: number): number {
  const rank = (i: number): [number, number] => [Math.abs(values[i]! - v), Math.abs(values[i]!)]
  return values.reduce((best, _, i) => {
    const [d, z] = rank(i)
    const [bd, bz] = rank(best)
    return d < bd || (d === bd && z < bz) ? i : best
  }, 0)
}
