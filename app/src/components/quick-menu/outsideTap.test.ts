import { afterEach, describe, expect, it, vi } from 'vitest'
import { outsideTap } from './outsideTap'

// The quick menu's layer with its panel inside, as QuickMenu.vue draws them.
function setup(phone = true) {
  const layer = document.createElement('div')
  const panel = document.createElement('div')
  layer.append(panel)
  document.body.append(layer)
  const close = vi.fn()
  const tap = outsideTap(() => phone, close)
  layer.addEventListener('pointerdown', e => tap.down(e as PointerEvent))
  layer.addEventListener('click', e => tap.click(e))
  const press = (down: Element, up: Element = down) => {
    down.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    up.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  }
  return { layer, panel, close, press }
}

afterEach(() => document.body.replaceChildren())

describe('outsideTap', () => {
  it('closes on a tap on the layer outside the panel', () => {
    const { layer, close, press } = setup()
    press(layer)
    expect(close).toHaveBeenCalledOnce()
  })

  it('stays open on a tap inside the panel, or one that slides on or off it', () => {
    const { layer, panel, close, press } = setup()
    press(panel)
    press(panel, layer)
    press(layer, panel)
    expect(close).not.toHaveBeenCalled()
  })

  it('stays open while a list, a menu or a Dialog is open: that press closes it first', () => {
    const { layer, close, press } = setup()
    const list = document.createElement('div')
    list.setAttribute('data-dismissable-layer', '')
    document.body.append(list)
    press(layer)
    expect(close).not.toHaveBeenCalled()
    list.remove()
    press(layer)
    expect(close).toHaveBeenCalledOnce()
  })

  it('does nothing off the phone', () => {
    const { layer, close, press } = setup(false)
    press(layer)
    expect(close).not.toHaveBeenCalled()
  })
})
