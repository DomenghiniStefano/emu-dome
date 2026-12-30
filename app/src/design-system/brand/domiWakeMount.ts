// Domì's awakening drawn inside the designer's splash (`ed-splash`), as `DomiWake.splash` of the
// package's `domi-wake.js`: the ground, glow, arcs, pixels and lettering stay the designer's, with
// their keyframes; only the character inside `ed-splash__body` is this one, and those effects start
// when he jumps. The springs and every attribute are domiWake.ts's.
import { C, U, WAKE_COLOURS, WAKE_MS, wakeFrame } from './domiWake'

/** When the designer's effects start: he is in the air. */
export const SPLASH_FX_AT_MS = 2120

/** The character's markup: the parts `wakeFrame` moves (`data-p`), `id` for its gradients. */
function markup(id: string): string {
  const { c1, c2, c3, arm, armShine, eye } = WAKE_COLOURS
  const box = `${(C - 50 * U).toFixed(2)} ${(C - 50 * U).toFixed(2)} ${(100 * U).toFixed(2)} ${(100 * U).toFixed(2)}`
  const inDomi = `translate(${C - 50 * U} ${C - 50 * U}) scale(${U})`
  const paint = `url(#${id}g)`
  const limb = (p: string) =>
    `<g data-p="${p}"><path d="M0 0V-19" stroke="${arm}" stroke-width="8.2" stroke-linecap="round"/><circle cy="-19" r="5.3" fill="${arm}"/><ellipse cx="-1.4" cy="-20.8" rx="2.2" ry="1.7" fill="${armShine}" fill-opacity=".85"/></g>`
  const keys = [0, 1, 2]
    .map(
      i =>
        `<path data-p="k${i}s"/><path data-p="k${i}r" fill="${paint}" stroke="${paint}" stroke-linejoin="round"/><path data-p="k${i}m"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" aria-hidden="true" style="display:block;width:100%;height:100%;overflow:visible">
<defs><radialGradient id="${id}g" gradientUnits="userSpaceOnUse" cx="${C}" cy="338" r="930"><stop offset="0" stop-color="${c1}"/><stop offset=".55" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></radialGradient>
<radialGradient id="${id}s"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><filter id="${id}f" x="-1.5" y="-1.5" width="4" height="4"><feGaussianBlur stdDeviation="30"/></filter></defs>
<ellipse data-p="sh" cx="${C}" cy="1103" rx="600" ry="62" fill="url(#${id}s)"/>
<g data-p="fig"><g transform="${inDomi}">${limb('al')}${limb('ar')}</g><path data-p="body" fill="${paint}"/><ellipse data-p="ap" cx="${C}"/>
<path data-p="gloss" transform="${inDomi}" d="M21.64 41.87A29.5 29.5 0 0 1 34.37 24.98" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>${keys}<path data-p="fs"/><path data-p="fr" fill="${paint}" stroke="${paint}"/><path data-p="fm"/>
<g data-p="eyes" fill="${eye}" stroke="${eye}" stroke-linejoin="round"><g data-p="eg" filter="url(#${id}f)"><path data-p="e0"/><path data-p="e1"/></g><path data-p="e2"/><path data-p="e3"/></g></g></svg>`
}

/** Domì asleep, the splash's first frame, as markup: index.html draws this copy before any script
 * runs, so the splash taking over does not jump (lib/splash.test.ts keeps the copy equal). */
export function asleep(id: string): string {
  const frame = wakeFrame(0)
  return markup(id).replace(
    /data-p="(\w+)"/g,
    (part, name: string) =>
      part +
      Object.entries(frame[name] ?? {})
        .map(([attr, value]) => ` ${attr}="${value}"`)
        .join(''),
  )
}

/**
 * Wakes Domì in `splash` (an `ed-splash`): draws him in place of its body and drives the splash's
 * own animations from his clock. With `still()` (the app's «Riduci le animazioni», asked again at
 * every frame: the setting may arrive after the start) he is shown already awake. `onAwake` is
 * called once, when he is: by his own clock, which a held-up frame does not advance, so whoever
 * waits for it never cuts the movement. Returns the stop.
 */
export function wakeSplash(
  splash: HTMLElement,
  id: string,
  still: () => boolean,
  onAwake: () => void,
): () => void {
  let told = false
  const awake = () => {
    if (told) return
    told = true
    onAwake()
  }
  const body = splash.querySelector<HTMLElement>('.ed-splash__body')
  if (!body) {
    awake()
    return () => {}
  }
  // The package's splash squashes its body: left on, a fresh slice of its CSS would move Domì twice.
  body.style.animation = 'none'
  body.innerHTML = markup(id)
  const parts = [...body.querySelectorAll('[data-p]')]
  const effects = splash.getAnimations?.({ subtree: true }) ?? []

  const draw = (ms: number) => {
    const frame = wakeFrame(ms)
    for (const part of parts)
      for (const [name, value] of Object.entries(frame[part.getAttribute('data-p')!] ?? {}))
        part.setAttribute(name, value)
  }
  const drive = (ms: number) => {
    for (const effect of effects) effect.currentTime = Math.max(0, ms - SPLASH_FX_AT_MS)
  }

  if (still()) {
    draw(WAKE_MS)
    drive(WAKE_MS)
    awake()
    return () => {}
  }

  for (const effect of effects) effect.pause()
  let time = 0
  let last = performance.now()
  draw(time)
  drive(time)
  let frame = requestAnimationFrame(function tick(now) {
    // Turned on meanwhile: the CSS has dropped the effects, only he is left to settle.
    if (still()) {
      draw(WAKE_MS)
      return awake()
    }
    // A held-up frame does not skip the movement.
    time += Math.max(0, Math.min(50, now - last))
    last = now
    draw(time)
    drive(time)
    if (time >= WAKE_MS) awake()
    frame = requestAnimationFrame(tick)
  })
  return () => cancelAnimationFrame(frame)
}
