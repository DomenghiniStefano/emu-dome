import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import Scan from './Scan.vue'

describe('Scan', () => {
  it('draws the package stage, hidden from readers, and the screen words as a status', () => {
    const w = mount(Scan, {
      props: { title: 'Ricerca in corso', framed: true },
      slots: { text: () => ['Nella cartella ', h('b', 'Giochi')], default: () => h('i', 'bar') },
    })
    const root = w.element as HTMLElement
    expect([...root.classList]).toEqual(['ed-scan', 'ed-scan--framed'])
    expect(root.getAttribute('role')).toBe('status')
    const stage = root.querySelector('.ed-scan__stage')!
    expect(stage.getAttribute('aria-hidden')).toBe('true')
    expect(stage.querySelectorAll('.ed-scan__item.is-game')).toHaveLength(3)
    expect(root.querySelector('.ed-scan__title')?.textContent).toBe('Ricerca in corso')
    expect(root.querySelector('.ed-scan__text b')?.textContent).toBe('Giochi')
    expect(root.lastElementChild?.textContent).toBe('bar')
    w.unmount()
  })

  it('stage only, still: no status, no words', () => {
    const w = mount(Scan, { props: { still: true } })
    const root = w.element as HTMLElement
    expect(root.classList.contains('is-still')).toBe(true)
    expect(root.getAttribute('role')).toBeNull()
    expect(root.children).toHaveLength(1)
    w.unmount()
  })
})
