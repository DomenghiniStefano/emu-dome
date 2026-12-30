import { afterEach, describe, expect, it } from 'vitest'
import { focusLitRow, rowOf, rowWaiter } from './rowFocus'

afterEach(() => {
  document.body.innerHTML = ''
})

/** happy-dom has no layout: scrolling is not under test. */
const row = (html: string) => {
  document.body.innerHTML = html
  const el = document.body.firstElementChild as HTMLElement
  el.scrollIntoView = () => {}
  return el
}

describe('rowOf', () => {
  it('finds a row drawing the key alone or with another', () => {
    row('<div><p data-setting-keys="speed.ffval speed.slow"></p></div>')
    expect(document.querySelector(rowOf('speed.slow'))).not.toBeNull()
    expect(document.querySelector(rowOf('speed.ffmode'))).toBeNull()
  })
})

describe('rowWaiter', () => {
  it('answers at once for a row already drawn', async () => {
    const box = row('<div><p id="a"></p></div>')
    expect((await rowWaiter(() => box).whenDrawn('#a'))?.id).toBe('a')
  })
  it('waits for a row drawn later', async () => {
    const box = row('<div></div>')
    const found = rowWaiter(() => box).whenDrawn('#late')
    box.innerHTML = '<p id="late"></p>'
    expect((await found)?.id).toBe('late')
  })
  it('gives up when stopped, and when another wait starts', async () => {
    const box = row('<div></div>')
    const waiter = rowWaiter(() => box)
    const first = waiter.whenDrawn('#a')
    const second = waiter.whenDrawn('#b')
    expect(await first).toBeNull()
    waiter.stop()
    expect(await second).toBeNull()
  })
})

describe('focusLitRow', () => {
  it('focuses the row’s control', () => {
    focusLitRow(row('<div><button id="c"></button></div>'))
    expect(document.activeElement?.id).toBe('c')
  })
  it('focuses a row with nothing to press, named by its title', () => {
    const el = row(
      '<div data-slot="ed-setting"><div data-slot="ed-setting__text">' +
        '<span id="t" data-slot="ed-setting__title"></span><span id="d"></span></div></div>',
    )
    focusLitRow(el)
    expect(document.activeElement).toBe(el)
    expect(el.getAttribute('aria-labelledby')).toBe('t')
    expect(el.getAttribute('aria-describedby')).toBe('d')
  })
})
