// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'
import { IlloScene } from './variants'

const css = readFileSync(
  resolve(cwd(), 'src/design-system/components/empty-state/illo.css'),
  'utf8',
)
const QUIET = ':is(.ed-illo--sm,.ed-empty--compact *):not(.ed-illo--lg,.ed-illo--xl)'
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The value of `prop` in every rule written for `selector`, the last one winning. */
function prop(selector: string, name: string): number | null {
  const rules = [...css.matchAll(new RegExp(`${esc(selector)}\\{([^}]*)\\}`, 'g'))]
  let value: number | null = null
  for (const [, body = ''] of rules) {
    const m = body.match(new RegExp(`${esc(name)}:(-?[\\d.]+)s`))
    if (m) value = Number(m[1])
  }
  return value
}

/** When a part leaves its resting pose, in % of the loop: the last stop holding the 0% pose
 * before the first stop that differs from it. */
function gestureStart(keyframes: string): number {
  const body = css.match(new RegExp(`@keyframes ${esc(keyframes)}\\{(.*?)\\}\\}`))?.[1]
  if (!body) throw new Error(`no @keyframes ${keyframes}`)
  const stops = [...body.matchAll(/([\d.%,]+)\{([^}]*)/g)].map(([, at = '', decl = '']) => ({
    at: at.split(',').map(parseFloat),
    pose: decl.replace(/;?animation-timing-function:[^;]*/g, ''),
  }))
  const rest = stops.find(s => s.at.includes(0))!.pose
  const moved = Math.min(...stops.filter(s => s.pose !== rest).flatMap(s => s.at))
  return Math.max(...stops.filter(s => s.pose === rest).flatMap(s => s.at.filter(a => a < moved)))
}

/** Seconds from the scene's mount to its gesture (`fig`; `bell` for the sleeping notifications). */
function gestureAt(scene: IlloScene, quiet: boolean): number {
  const part = scene === IlloScene.Notifications ? 'bell' : 'fig'
  const base = `.ed-illo.is-live.ed-illo--${scene}`
  const period = quiet
    ? (prop(`${base}${QUIET}`, '--ed-illo-p') ?? prop(`.ed-illo--${scene}${QUIET}`, '--ed-illo-p'))
    : (prop(base, '--ed-illo-p') ?? prop(`.ed-illo--${scene}.is-live`, '--ed-illo-p'))
  if (period === null) throw new Error(`no period for ${scene}`)
  const t0 = (quiet ? prop(`${base}${QUIET}`, '--ed-illo-t0') : null) ?? 0
  return (gestureStart(`ed-illo-${scene}-${quiet ? 'q-' : ''}${part}`) / 100) * period + t0
}

// The quiet scene (compact shape, `--sm`) is what an inner page's empty state shows on the phone;
// written as the package has it, Domì stays still 3 to 6 s before his gesture, so the empty state
// came in frozen and moved only later. Its loop starts far enough in that the gesture comes when
// the full scene's does.
describe('an empty state moves with its page', () => {
  it.each(Object.values(IlloScene))('%s: the quiet gesture comes with the full one', scene => {
    expect(gestureAt(scene, true)).toBeCloseTo(gestureAt(scene, false), 1)
  })

  it('the full scenes act within the page entrance and a beat (DS.md §4: act, then pause)', () => {
    for (const scene of Object.values(IlloScene).filter(s => s !== IlloScene.Notifications))
      expect(gestureAt(scene, false), scene).toBeLessThan(0.8)
  })
})
