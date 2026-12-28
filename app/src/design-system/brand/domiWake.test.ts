import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WAKE_COLOURS, WAKE_MS, at, blink, bounce, hop, spring, wakeFrame } from './domiWake'
import { SPLASH_FX_AT_MS, wakeSplash } from './domiWakeMount'

describe('springs and timings', () => {
  it('holds its start until the first event, then settles on the target', () => {
    const s = spring(0, 2, 1, [[1, 10]])
    expect(at(s, 0.9)).toBe(0)
    expect(at(s, 1.2)).toBeGreaterThan(0)
    expect(at(s, 5)).toBeCloseTo(10, 3)
    // Critically damped: never past it.
    expect(Math.max(...s)).toBeLessThanOrEqual(10)
    expect(at(s, 9)).toBe(at(s, 5))
    expect(at(s, -1)).toBe(at(s, 0))
  })

  it('overshoots under damping, takes a new frequency with an event, is knocked by a hit', () => {
    expect(Math.max(...spring(0, 2, 0.3, [[0, 1]]))).toBeGreaterThan(1.2)
    const slow = spring(0, 1, 1, [[0, 1]])
    const quickened = spring(0, 1, 1, [[0, 1, 4]])
    expect(at(quickened, 0.2)).toBeGreaterThan(at(slow, 0.2))
    const knocked = spring(0, 3, 0.5, [], [[1, 5]])
    expect(at(knocked, 0.99)).toBe(0)
    expect(at(knocked, 1.05)).toBeGreaterThan(0)
    expect(at(knocked, 5)).toBeCloseTo(0, 3)
  })

  it('hops and blinks only inside their time', () => {
    expect(hop(1, 1, 0.5, 200)).toBe(0)
    expect(hop(1.25, 1, 0.5, 200)).toBe(200)
    expect(hop(1.5, 1, 0.5, 200)).toBe(0)
    expect(blink(0.9, 1)).toBe(0)
    expect(blink(1.09, 1)).toBe(1)
    expect(blink(1.3, 1)).toBe(0)
    expect(bounce(3.11)).toBeCloseTo(205)
    expect(bounce(3.485)).toBeCloseTo(40)
  })
})

describe('the timeline', () => {
  it('starts as the mark: standing still, eyes unlit, the screen only a carving', () => {
    const f = wakeFrame(0)
    expect(f.fig!.transform).toContain('translate(0 0.00)')
    expect(f.eyes!.opacity).toBe('0.000')
    expect(f.fm!.fill).toBe('rgb(15,13,11)') // the splash's ground
  })

  it('is in the air at the top of the hop', () => {
    expect(wakeFrame(3110).fig!.transform).toContain('translate(0 -205.00)')
  })

  it('ends awake: eyes lit, the screen dark, his feet on the ground', () => {
    const f = wakeFrame(WAKE_MS)
    expect(f.eyes!.opacity).toBe('1.000')
    expect(f.fm!.fill).toBe('rgb(42,26,3)')
    expect(f.fig!.transform).toContain('translate(0 0.00)')
  })

  it('goes on blinking after the end', () => {
    // Blinks every 5.3 s past 6 s: shut at 6.09, open at 7.
    expect(wakeFrame(6090).e0!.d).not.toBe(wakeFrame(7000).e0!.d)
  })

  it('takes Domì’s own colours', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/design-system/components/domi/domi.css'),
      'utf8',
    )
    const names = {
      c1: 'c1',
      c2: 'c2',
      c3: 'c3',
      arm: 'arm',
      armShine: 'arm-shine',
      ink: 'ink',
      base: 'base',
      eye: 'eye',
    } as const
    for (const [key, name] of Object.entries(names))
      expect(css).toContain(`--ed-domi-${name}:${WAKE_COLOURS[key as keyof typeof names]};`)
  })
})

describe('wakeSplash', () => {
  afterEach(() => vi.useRealTimers())

  const splash = () => {
    const el = document.createElement('div')
    el.innerHTML = '<span class="ed-splash__body"></span>'
    const effect = { pause: vi.fn(), currentTime: -1 }
    el.getAnimations = () => [effect as unknown as Animation]
    return { el, effect }
  }
  const moving = () => vi.useFakeTimers()

  it('draws every part the timeline moves, and no other', () => {
    const { el } = splash()
    wakeSplash(
      el,
      'x',
      () => true,
      () => {},
    )
    const parts = [...el.querySelectorAll('[data-p]')].map(p => p.getAttribute('data-p')!)
    expect(parts.sort()).toEqual(Object.keys(wakeFrame(0)).sort())
  })

  it('starts the designer’s effects when he jumps, and stops asking for frames', () => {
    moving()
    const { el, effect } = splash()
    const stop = wakeSplash(
      el,
      'x',
      () => false,
      () => {},
    )
    expect(effect.pause).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(SPLASH_FX_AT_MS - 100)
    expect(effect.currentTime).toBe(0)
    vi.advanceTimersByTime(600)
    expect(effect.currentTime).toBeGreaterThan(400)
    expect(effect.currentTime).toBeLessThan(600)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('«Riduci le animazioni» arriving while he wakes leaves him awake and the effects alone', () => {
    moving()
    const { el, effect } = splash()
    let still = false
    const onAwake = vi.fn()
    wakeSplash(el, 'x', () => still, onAwake)
    vi.advanceTimersByTime(500)
    const driven = effect.currentTime
    still = true
    vi.advanceTimersByTime(500)
    expect(el.querySelector('[data-p="eyes"]')!.getAttribute('opacity')).toBe('1.000')
    expect(effect.currentTime).toBe(driven)
    expect(vi.getTimerCount()).toBe(0)
    expect(onAwake).toHaveBeenCalledOnce()
  })

  it('stills the body before it takes the splash’s animations', () => {
    const { el } = splash()
    let body: string | undefined
    el.getAnimations = () => {
      body = el.querySelector<HTMLElement>('.ed-splash__body')!.style.animation
      return []
    }
    wakeSplash(
      el,
      'x',
      () => true,
      () => {},
    )
    expect(body).toBe('none')
  })

  it('tells he is awake once, at the end of his own time', () => {
    moving()
    const onAwake = vi.fn()
    const stop = wakeSplash(splash().el, 'x', () => false, onAwake)
    vi.advanceTimersByTime(WAKE_MS - 100)
    expect(onAwake).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(onAwake).toHaveBeenCalledOnce()
    stop()
  })

  it('without a body there is nothing to wait for', () => {
    const onAwake = vi.fn()
    wakeSplash(document.createElement('div'), 'x', () => false, onAwake)()
    expect(onAwake).toHaveBeenCalledOnce()
  })
})
