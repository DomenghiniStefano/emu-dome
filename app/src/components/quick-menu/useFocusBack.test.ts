import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { useFocusBack } from './useFocusBack'

// A stand-in for the quick menu: it takes the focus when it opens.
const Menu = defineComponent({
  setup() {
    useFocusBack()
    return () => h('button', { autofocus: true, 'data-menu': '' }, 'Riprendi il gioco')
  },
  mounted() {
    ;(this.$el as HTMLElement).focus()
  },
})

afterEach(() => {
  document.body.innerHTML = ''
})

function question() {
  document.body.innerHTML =
    '<div role="alertdialog"><button>Ricomincia</button><button id="resume">Riprendi</button></div>'
  const resume = document.getElementById('resume')!
  resume.focus()
  return resume
}

describe('useFocusBack', () => {
  it('the menu closed, the focus is back on the question’s control that had it', () => {
    const resume = question()
    const menu = mount(Menu, { attachTo: document.body })
    expect(document.activeElement?.hasAttribute('data-menu')).toBe(true)
    menu.unmount()
    expect(document.activeElement).toBe(resume)
  })

  it('leaves the focus where something else put it meanwhile', () => {
    question()
    const menu = mount(Menu, { attachTo: document.body })
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    menu.unmount()
    expect(document.activeElement).toBe(other)
  })

  it('does nothing when that control is gone', () => {
    const resume = question()
    const menu = mount(Menu, { attachTo: document.body })
    resume.closest('[role=alertdialog]')!.remove()
    menu.unmount()
    expect(document.activeElement).toBe(document.body)
  })
})
