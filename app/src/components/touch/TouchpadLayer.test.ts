import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TouchpadLayer from './TouchpadLayer.vue'
import { TOUCHPAD_RADIUS_PX } from './touchpad'

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const REGION = { left: 0, top: 38, right: 360, bottom: 320 }

function layer(mode: 'dpad' | 'stick' = 'dpad', onDirs?: (dirs: string[]) => void) {
  wrapper = mount(TouchpadLayer, {
    props: {
      onDirs,
      regions: [REGION],
      area: { width: 360, height: 780 },
      mode,
      skin: 'smoke',
      opacity: 100,
    },
  })
  return wrapper
}

/** A pointer event on the pad, as the browser sends it (captured, so it needs no hit test). */
async function touch(
  w: VueWrapper,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  pointerId: number,
  x: number,
  y: number,
) {
  const el = w.find('div').element
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(e, { pointerId, clientX: x, clientY: y })
  el.dispatchEvent(e)
  await w.vm.$nextTick()
}

describe('the touchpad layer', () => {
  it('is invisible at rest and puts a ring where the finger lands', async () => {
    const w = layer()
    expect(w.find('[data-touchpad-ring]').exists()).toBe(false)
    await touch(w, 'pointerdown', 1, 100, 150)
    const ring = w.find('[data-touchpad-ring]')
    expect(ring.exists()).toBe(true)
    expect(ring.attributes('style')).toContain('left: 27.7')
    expect(ring.attributes('style')).toContain('top: 19.23')
    // The controls' Circle Pad, held, in the chosen style.
    expect(ring.find('[data-slot="ed-pad"]').attributes('data-pad')).toBe('smoke')
    expect(ring.find('[data-slot="ed-pad__knob"]').exists()).toBe(true)
    await touch(w, 'pointerup', 1, 100, 150)
    expect(w.find('[data-touchpad-ring]').exists()).toBe(false)
  })

  it('leans the knob the way the finger went, as far as the Circle Pad lets it', async () => {
    const w = layer('stick')
    await touch(w, 'pointerdown', 1, 100, 150)
    await touch(w, 'pointermove', 1, 100 + 4 * TOUCHPAD_RADIUS_PX, 150)
    expect(w.find('[data-slot="ed-pad__knob"]').attributes('style')).toContain(
      'translate(24px, 0px)',
    )
  })

  it('presses the directions the finger leans to and lets go on the lift', async () => {
    const w = layer()
    await touch(w, 'pointerdown', 1, 100, 150)
    await touch(w, 'pointermove', 1, 100 + TOUCHPAD_RADIUS_PX, 150)
    await touch(w, 'pointermove', 1, 100 + TOUCHPAD_RADIUS_PX, 150 - TOUCHPAD_RADIUS_PX)
    await touch(w, 'pointerup', 1, 100, 150)
    expect(w.emitted('dirs')).toEqual([[['right']], [['right', 'up']], [[]]])
    expect(w.emitted('stick')).toBeUndefined()
  })

  it('moves the stick instead on a console with an analog one', async () => {
    const w = layer('stick')
    await touch(w, 'pointerdown', 1, 100, 150)
    await touch(w, 'pointermove', 1, 100 - TOUCHPAD_RADIUS_PX, 150)
    await touch(w, 'pointercancel', 1, 0, 0)
    expect(w.emitted('stick')).toEqual([
      [-1, 0],
      [0, 0],
    ])
    expect(w.emitted('dirs')).toBeUndefined()
  })

  it('lets go of what the finger holds when the pad goes away', async () => {
    const dirs = vi.fn()
    const w = layer('dpad', dirs)
    await touch(w, 'pointerdown', 1, 100, 150)
    await touch(w, 'pointermove', 1, 100, 150 + TOUCHPAD_RADIUS_PX)
    expect(dirs).toHaveBeenLastCalledWith(['down'])
    w.unmount()
    expect(dirs).toHaveBeenLastCalledWith([])
    wrapper = null
  })

  it('takes one finger at a time', async () => {
    const w = layer()
    await touch(w, 'pointerdown', 1, 100, 150)
    await touch(w, 'pointerdown', 2, 300, 200)
    await touch(w, 'pointermove', 2, 300 + TOUCHPAD_RADIUS_PX, 200)
    expect(w.emitted('dirs')).toBeUndefined()
  })
})
