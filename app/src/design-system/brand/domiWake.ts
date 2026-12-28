// Domì wakes up (Trello #503): the mark, «Domì spento», becomes the mascot. The designer's
// `domi-wake.js` (package «Dome: loghi e risvegli»), its `emu` app alone, here as the pure half:
// springs, timings and, for any time, every attribute of every part. domiWakeMount.ts draws it.
// One continuous drawing (no cross-fades): springs move every part, gravity drives the hop.
// Coordinates are the mark's own; the box is `ed-domi`'s 100 x 100, arms and hop overflow it.

/** The designer's colours: `ed-domi`'s defaults (domi.css, checked by domiWake.test.ts), the
 * console keys' `key`, and the splash's ground, which fills the carvings before he wakes. */
export const WAKE_COLOURS = {
  c1: '#ffc847',
  c2: '#faa40f',
  c3: '#cd860c',
  arm: '#ef9b0d',
  armShine: '#ffc23d',
  ink: '#2a1a03',
  key: '#573706',
  base: '#4a2e03',
  eye: '#ffd36b',
  ground: '#0f0d0b',
} as const

/** One `ed-domi` unit (1/100 of the box) and the dome's centre and radius, in the mark's units. */
export const U = 607.5 / 38
export const C = 607.5
const HZ = 240
const END = 5
const N = END * HZ
/** The whole awakening; after it the springs rest and only breath and blinks go on. */
export const WAKE_MS = END * 1000

/** Hop: launch, landing, end of the small bounce (s). */
const J = 2.86
const L1 = J + 0.5
const L2 = L1 + 0.25
const BLINKS = [1.86, 2.27, 4.2]

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => {
  const k = clamp(x)
  return k * k * (3 - 2 * k)
}
const f1 = (x: number) => x.toFixed(2)

/** [time s, target, frequency Hz?, damping?] */
type SpringEvent = [number, number, number?, number?]
/** [time s, velocity added] */
type SpringHit = [number, number]

/** A damped spring sampled at 240 Hz over the whole awakening: from `x`, frequency `f`, damping
 * `z`, its target (and, if given, frequency and damping) changed by `events`, knocked by `hits`. */
export function spring(
  x: number,
  f: number,
  z: number,
  events: SpringEvent[],
  hits: SpringHit[] = [],
): Float32Array {
  const out = new Float32Array(N + 1)
  let v = 0
  let to = x
  let e = 0
  let h = 0
  for (let i = 0; i <= N; i++) {
    const t = i / HZ
    for (let ev = events[e]; ev && ev[0] <= t; ev = events[++e]) {
      to = ev[1]
      f = ev[2] ?? f
      z = ev[3] ?? z
    }
    for (let hit = hits[h]; hit && hit[0] <= t; hit = hits[++h]) v += hit[1]
    const w = 2 * Math.PI * f
    v += (w * w * (to - x) - 2 * z * w * v) / HZ
    x += v / HZ
    out[i] = x
  }
  return out
}

/** A spring's value at `t` s, held at its ends. */
export function at(samples: Float32Array, t: number): number {
  const x = clamp(t, 0, END) * HZ
  const i = Math.min(N - 1, x | 0)
  return lerp(samples[i]!, samples[i + 1]!, x - i)
}

/** A ballistic hop from `from`, `length` s long, `height` high. */
export function hop(t: number, from: number, length: number, height: number): number {
  const u = (t - from) / length
  return u > 0 && u < 1 ? 4 * height * u * (1 - u) : 0
}

/** How shut the eyes are (0 open, 1 shut) in the blink starting at `from`. */
export function blink(t: number, from: number): number {
  const d = t - from
  if (d < 0 || d > 0.27) return 0
  if (d < 0.08) return smooth(d / 0.08)
  return d < 0.1 ? 1 : 1 - smooth((d - 0.1) / 0.17)
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: number[], b: number[], k: number) =>
  `rgb(${a.map((v, i) => Math.round(lerp(v, b[i]!, k))).join()})`

type Point = [number, number]

const rotate = (x: number, y: number, ox: number, oy: number, degrees: number): Point => {
  const r = (degrees * Math.PI) / 180
  return [
    ox + Math.cos(r) * (x - ox) - Math.sin(r) * (y - oy),
    oy + Math.sin(r) * (x - ox) + Math.cos(r) * (y - oy),
  ]
}

/** A closed path through `points` (around the centre), corners rounded by `r`, turned `degrees`. */
function polygon(points: Point[], r: number, cx: number, cy: number, degrees: number): string {
  const n = points.length
  const place = (p: Point) =>
    rotate(cx + p[0], cy + p[1], cx, cy, degrees)
      .map(f1)
      .join(' ')
  let path = ''
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n]!
    const b = points[i]!
    const c = points[(i + 1) % n]!
    const towards = (u: Point): Point => {
      const length = Math.hypot(u[0] - b[0], u[1] - b[1]) || 1
      const k = Math.min(r, length / 2) / length
      return [b[0] + (u[0] - b[0]) * k, b[1] + (u[1] - b[1]) * k]
    }
    const from = towards(a)
    const to = towards(c)
    const handle = (p: Point): Point => [lerp(p[0], b[0], 0.5523), lerp(p[1], b[1], 0.5523)]
    path += `${i ? 'L' : 'M'}${place(from)}C${place(handle(from))} ${place(handle(to))} ${place(to)}`
  }
  return `${path}Z`
}

const rect = (cx: number, cy: number, w: number, h: number, r: number, degrees: number) =>
  polygon(
    [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ],
    r,
    cx,
    cy,
    degrees,
  )

/** The d-pad: `length` across, arms `width` wide. */
function cross(
  cx: number,
  cy: number,
  length: number,
  width: number,
  r: number,
  degrees: number,
): string {
  const a = length / 2
  const b = width / 2
  return polygon(
    [
      [-b, -a],
      [b, -a],
      [b, -b],
      [a, -b],
      [a, b],
      [b, b],
      [b, a],
      [-b, a],
      [-b, b],
      [-a, b],
      [-a, -b],
      [-b, -b],
    ],
    r,
    cx,
    cy,
    degrees,
  )
}

const circle = (cx: number, cy: number, r: number) =>
  `M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`

/** Every part's movement, by name. */
const S = {
  col: spring(0, 1.5, 1, [[0.34, 1]]),
  dep: spring(1, 2.1, 1, [[0.36, 0]]),
  base: spring(0, 1.45, 0.74, [[0.42, 1]]),
  face: spring(0, 1.5, 0.7, [[0.44, 1]]),
  gloss: spring(0, 1.1, 1, [[0.75, 1]]),
  lit: spring(0, 2.4, 1, [[0.86, 1]]),
  lid: spring(0, 2.2, 0.9, [
    [1, 0.36],
    [1.32, 0.05, 2.4, 0.95],
    [1.64, 1, 2.9, 0.46],
  ]),
  shiver: spring(0, 7.5, 0.13, [], [[1.68, 60]]),
  joy: spring(0, 4.6, 0.85, [
    [J - 0.1, 1],
    [4.02, 0, 3.4, 0.95],
  ]),
  sq: spring(
    0,
    3,
    0.44,
    [
      [0.34, 0.05],
      [0.56, 0],
      [1.62, -0.035],
      [1.8, 0],
      [J - 0.24, 0.15, 3.1, 0.62],
      [J - 0.03, -0.065, 4, 0.55],
      [J + 0.14, 0, 2.6, 0.5],
    ],
    [
      [L1, 3.4],
      [L2, 1.3],
    ],
  ),
  out: spring(0, 3, 0.62, [
    [J - 0.06, 1],
    [4.12, 0, 2.2, 0.9],
  ]),
  arm: spring(80, 2.7, 0.4, [
    [J - 0.06, 104],
    [J + 0.12, 44],
    [L1 - 0.1, 34],
    [L1 + 0.03, 92],
    [L1 + 0.24, 58],
    [4, 76],
  ]),
  gx: spring(0, 5.2, 0.88, [
    [1.98, -1],
    [2.3, 1],
    [2.6, 0],
  ]),
  gy: spring(0, 4, 0.85, [
    [1, 0.25],
    [1.64, -0.35],
    [1.95, 0],
    [J - 0.06, -0.4],
    [L1, 0.1],
    [L2 + 0.1, 0],
  ]),
  hx: spring(0, 2.3, 0.68, [
    [2.03, -1],
    [2.36, 1],
    [2.68, 0],
  ]),
  lean: spring(
    0,
    2,
    0.42,
    [
      [2.03, -2.4],
      [2.36, 2.4],
      [2.66, 0],
    ],
    [[1.66, 34]],
  ),
}
const KEY_SPRINGS = [0, 0.045, 0.09].map(d => spring(0, 1.55, 0.68, [[0.48 + d, 1]]))

/** The screen's centre once he is Domì, the mark's screen centre, and each key's two places. */
const FACE: Point = [C, C - 4 * U]
const MARK_FACE = rotate(C, 372, C, 540, -5)
const inDomi = (x: number, y: number): Point => [C + (x - 50) * U, C + (y - 50) * U]
const KEYS = (
  [
    [
      [405, 734],
      [41, 66.9],
    ],
    [
      [716, 764],
      [57.4, 67.8],
    ],
    [
      [838, 712],
      [62.8, 65.8],
    ],
  ] as [Point, Point][]
).map(([mark, domi]): [Point, Point] => [
  rotate(...mark, C, 540, -5),
  rotate(...inDomi(...domi), ...FACE, -5),
])

/** The hop's height at `t` s: the jump, then the small bounce. */
export const bounce = (t: number) => hop(t, J, 0.5, 205) + hop(t, L1, 0.25, 40)

/** The parts' `data-p` names, every one of them given attributes by `wakeFrame`. */
export type WakeFrame = Record<string, Record<string, string>>

/** Every attribute of every part `ms` after he starts to wake. */
export function wakeFrame(ms: number): WakeFrame {
  const t = ms / 1000
  const g = (name: keyof typeof S) => at(S[name], t)
  const ground = rgb(WAKE_COLOURS.ground)
  const col = clamp(g('col'))
  const base = g('base')
  const hx = g('hx')
  const joy = clamp(g('joy'))
  const y = bounce(t)
  const idle = smooth((t - 3.9) / 1.2)
  const breath = Math.sin(((t - 3.9) * 2 * Math.PI) / 3.4) * 0.009 * idle
  const q = g('sq') - breath
  const k = Math.min(1, y / 205)
  const ink = mix(ground, rgb(WAKE_COLOURS.ink), col)
  const key = mix(ground, rgb(WAKE_COLOURS.key), col)
  const dep = Math.max(0, g('dep'))
  const out: WakeFrame = {}

  out.fig = {
    transform: `translate(0 ${f1(-y)}) translate(${C} 1103) rotate(${f1(g('lean') + g('shiver') * 0.55)}) scale(${(1 + q * 0.72).toFixed(4)} ${(1 - q).toFixed(4)}) translate(${-C} -1103)`,
  }
  out.sh = {
    opacity: (clamp(base) * (1 - 0.6 * k)).toFixed(3),
    transform: `translate(${C} 0) scale(${f1((1 - 0.3 * k) * (1 + q * 0.5))} 1) translate(${-C} 0)`,
  }
  // The silhouette: the family's dome grows its foot and becomes the mascot's body.
  const yc = lerp(970, 1023.2, base)
  const dx = Math.sqrt(C * C - (yc - C) ** 2)
  const ry = lerp(54, 87.9, base)
  out.body = {
    d: `M${f1(C - dx)} ${f1(yc)}A${C} ${C} 0 1 1 ${f1(C + dx)} ${f1(yc)}A${f1(dx)} ${f1(ry)} 0 0 1 ${f1(C - dx)} ${f1(yc)}Z`,
  }
  out.ap = {
    cy: f1(lerp(949, 1028, base)),
    rx: f1(lerp(476, 376, base)),
    ry: f1(lerp(63, 52.8, base)),
    fill: mix(ground, rgb(WAKE_COLOURS.base), col),
  }
  out.gloss = { 'stroke-opacity': (0.42 * clamp(g('gloss'))).toFixed(3) }

  // The screen, from the mark's carving to his face, then the three keys under it.
  const face = g('face')
  const gy = g('gy')
  const X = lerp(MARK_FACE[0], FACE[0], face) + hx * 36
  const Y = lerp(MARK_FACE[1], FACE[1], face) + gy * 16
  const w = lerp(716, 735.4, face) * (1 - 0.035 * Math.abs(hx))
  const h = lerp(372, 431.6, face)
  const r = lerp(108, 112, face)
  out.fs = { d: rect(X - 10 * dep, Y + 52 * dep, w, h, r, -5), fill: key }
  out.fr = { d: rect(X, Y, w, h, r, -5), 'stroke-width': f1(30 * dep) }
  out.fm = { d: rect(X, Y, w, h, r, -5), fill: ink }
  KEYS.forEach(([from, to], i) => {
    const m = at(KEY_SPRINGS[i]!, t)
    const cx = lerp(from[0], to[0], m) + hx * 25
    const cy = lerp(from[1], to[1], m) + gy * 9
    const radius = i ? lerp(43, 30.4, m) : 0
    const shape = (below: number) =>
      i
        ? circle(cx, cy + below, radius)
        : cross(cx, cy + below, lerp(176, 147, m), lerp(60, 50, m), 14, -5)
    out[`k${i}s`] = { d: shape(24 * dep), fill: key }
    out[`k${i}r`] = { d: shape(0), 'stroke-width': f1(16 * dep) }
    out[`k${i}m`] = { d: shape(0), fill: key }
  })

  // The eyes: one shape from a line of light, to a pixel, to a smile.
  const ox = g('gx') * 84
  const oy = gy * 46
  const shut = Math.max(
    0,
    ...BLINKS.map(from => blink(t, from)),
    t > 6 ? blink((t - 6) % 5.3, 0) : 0,
  )
  const lit = clamp(g('lit'))
  const L = Math.max(0, g('lid') * (1 - shut))
  const open = clamp(L * 2.2)
  let sw = lerp(1.5, 3.2, open)
  const half = lerp(3.7, 3, clamp(L))
  let hh = Math.max(0, 4 * L - sw / 2)
  let a = (half - sw / 2) * lit
  const j1 = smooth(joy * 1.7)
  const j2 = smooth((joy - 0.3) / 0.7)
  sw = lerp(sw, 2.8, j1)
  hh = lerp(hh, 0, j1)
  a = lerp(a, 4.2, joy)
  const ye = lerp(0, 1.5, j2)
  const yc2 = lerp(lerp(1.5, 0, open), -5.5, j2)
  const eye = `M${f1(-a)} ${f1(ye + hh)}Q0 ${f1(yc2 + hh)} ${f1(a)} ${f1(ye + hh)}L${f1(a)} ${f1(ye - hh)}Q0 ${f1(yc2 - hh)} ${f1(-a)} ${f1(ye - hh)}Z`
  out.eyes = {
    transform: `translate(${f1(X)} ${f1(Y)}) rotate(-5) translate(${f1(ox)} ${f1(oy)}) scale(${U})`,
    'stroke-width': sw.toFixed(3),
    opacity: lit.toFixed(3),
  }
  for (const i of [0, 1, 2, 3])
    out[`e${i}`] = { d: eye, transform: `translate(${i % 2 ? 9.5 : -9.5} 0)` }
  out.eg = { opacity: (0.5 + 0.25 * clamp(L)).toFixed(2) }

  // The arms come out for the hop.
  const armOut = g('out')
  const angle = g('arm')
  const arm = (side: number, x: number) =>
    `translate(${x} 58) rotate(${f1(side * angle)}) translate(0 ${f1(22 * (1 - armOut))})`
  out.al = { transform: arm(-1, 20) }
  out.ar = { transform: arm(1, 80) }
  return out
}
