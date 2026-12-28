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

  // What the package's own `domi-wake.js` gives at those times (`app: 'emu'`): asleep and
  // stretching, at the top of the hop, awake.
  it.each([
    [
      1700,
      {
        'fig transform':
          'translate(0 0.00) translate(607.5 1103) rotate(1.56) scale(0.9821 1.0249) translate(-607.5 -1103)',
        'sh transform': 'translate(607.5 0) scale(0.99 1) translate(-607.5 0)',
        'al transform': 'translate(20 58) rotate(-80.00) translate(0 22.00)',
        'body d':
          'M164.49 1023.19A607.5 607.5 0 1 1 1050.51 1023.19A443.01 87.89 0 0 1 164.49 1023.19Z',
        'fs d':
          'M232.15 470.98C226.76 409.36 272.34 355.04 333.96 349.65L843.42 305.08C905.04 299.69 959.36 345.27 964.75 406.89L982.85 613.70C988.24 675.32 942.66 729.64 881.03 735.03L371.58 779.60C309.96 785.00 255.64 739.41 250.25 677.79Z',
        'eyes transform':
          'translate(607.50 542.34) rotate(-5) translate(0.00 -3.47) scale(15.986842105263158)',
        'eyes stroke-width': '3.200',
        'eg opacity': '0.62',
        'e0 d': 'M-1.76 0.34Q0 0.34 1.76 0.34L1.76 -0.34Q0 -0.34 -1.76 -0.34Z',
      },
    ],
    [
      3110,
      {
        'fig transform':
          'translate(0 -205.00) translate(607.5 1103) rotate(0.06) scale(0.9929 1.0098) translate(-607.5 -1103)',
        'sh transform': 'translate(607.5 0) scale(0.70 1) translate(-607.5 0)',
        'al transform': 'translate(20 58) rotate(-41.79) translate(0 -0.37)',
        'body d':
          'M164.50 1023.20A607.5 607.5 0 1 1 1050.50 1023.20A443.00 87.90 0 0 1 164.50 1023.20Z',
        'fs d':
          'M231.84 465.77C226.45 404.15 272.03 349.83 333.65 344.44L842.77 299.90C904.39 294.50 958.71 340.09 964.10 401.71L982.19 608.52C987.59 670.14 942.00 724.46 880.38 729.85L371.27 774.39C309.65 779.79 255.33 734.20 249.94 672.58Z',
        'eyes transform':
          'translate(607.02 537.15) rotate(-5) translate(0.00 -18.42) scale(15.986842105263158)',
        'eyes stroke-width': '2.800',
        'eg opacity': '0.75',
        'e0 d': 'M-4.20 1.50Q0 -5.50 4.20 1.50L4.20 1.50Q0 -5.50 -4.20 1.50Z',
      },
    ],
    [
      5000,
      {
        'fig transform':
          'translate(0 0.00) translate(607.5 1103) rotate(0.00) scale(0.9943 1.0079) translate(-607.5 -1103)',
        'sh transform': 'translate(607.5 0) scale(1.00 1) translate(-607.5 0)',
        'al transform': 'translate(20 58) rotate(-76.01) translate(0 22.00)',
        'body d':
          'M164.50 1023.20A607.5 607.5 0 1 1 1050.50 1023.20A443.00 87.90 0 0 1 164.50 1023.20Z',
        'fs d':
          'M232.15 472.19C226.76 410.57 272.34 356.25 333.96 350.86L843.42 306.29C905.04 300.90 959.36 346.48 964.75 408.10L982.85 614.91C988.24 676.53 942.66 730.85 881.04 736.25L371.58 780.82C309.96 786.21 255.64 740.63 250.25 679.00Z',
        'eyes transform':
          'translate(607.50 543.55) rotate(-5) translate(-0.00 -0.00) scale(15.986842105263158)',
        'eyes stroke-width': '3.200',
        'eg opacity': '0.75',
        'e0 d': 'M-1.40 2.40Q0 2.40 1.40 2.40L1.40 -2.40Q0 -2.40 -1.40 -2.40Z',
      },
    ],
  ])('at %i ms it is the designer’s frame', (ms, theirs) => {
    const frame = wakeFrame(ms)
    const ours = Object.fromEntries(
      Object.keys(theirs).map(key => {
        const [part, attribute] = key.split(' ') as [string, string]
        return [key, frame[part]?.[attribute]]
      }),
    )
    expect(ours).toEqual(theirs)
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
