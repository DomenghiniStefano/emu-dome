import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import Scan from './Scan.vue'

describe('Scan', () => {
  it('draws the package stage, hidden from readers, the words and the Progress', () => {
    const w = mount(Scan, {
      props: { title: 'Ricerca in corso', framed: true },
      slots: { text: () => ['Nella cartella ', h('b', 'Giochi')], default: () => h('i', 'bar') },
    })
    const root = w.element as HTMLElement
    expect([...root.classList]).toEqual(['ed-scan', 'ed-scan--framed'])
    // The Progress announces its own count: no second live region around it.
    expect(root.getAttribute('role')).toBeNull()
    const stage = root.querySelector('.ed-scan__stage')!
    expect(stage.getAttribute('aria-hidden')).toBe('true')
    expect(stage.querySelectorAll('.ed-scan__item.is-game')).toHaveLength(3)
    expect(root.querySelector('.ed-scan__title')?.textContent).toBe('Ricerca in corso')
    expect(root.querySelector('.ed-scan__text b')?.textContent).toBe('Giochi')
    expect(root.lastElementChild?.textContent).toBe('bar')
    w.unmount()
  })

  it('words with no Progress are a status', () => {
    const w = mount(Scan, { props: { title: 'Ricerca in corso' } })
    expect(w.element.getAttribute('role')).toBe('status')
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

  it('stopped while running, its animations go back to the still pose', async () => {
    const w = mount(Scan)
    const animation = { animationName: 'ed-scan-belt', currentTime: 3000 }
    const transition = { currentTime: 100 }
    Object.assign(w.element, { getAnimations: () => [animation, transition] })
    document.documentElement.dataset.motion = 'reduce'
    await Promise.resolve()
    expect(animation.currentTime).toBe(0)
    expect(transition.currentTime).toBe(100)
    delete document.documentElement.dataset.motion

    animation.currentTime = 3000
    await w.setProps({ still: true })
    expect(animation.currentTime).toBe(0)
    w.unmount()
  })
})
