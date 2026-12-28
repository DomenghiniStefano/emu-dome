import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, useTemplateRef } from 'vue'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import { useFocusKept } from './useFocusKept'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 4; i++) await nextTick()
}

// The Library's swap: «Choose a folder» (empty), the search's scene (nothing to focus), the games.
type Shown = 'empty' | 'scan' | 'games'

function setup() {
  const shown = ref<Shown>('empty')
  const Page = defineComponent(() => {
    const page = useTemplateRef<HTMLElement>('page')
    useFocusKept(page, [shown])
    return () =>
      h('div', [
        h('nav', [h('button', { 'aria-current': 'page' }, 'Library')]),
        h('main', { ref: 'page' }, [
          shown.value === 'empty' && h('button', { 'data-nav-initial': '' }, 'Choose a folder'),
          shown.value === 'scan' && h('p', 'Searching'),
          shown.value === 'games' && h('button', 'Pocket Quest'),
        ]),
      ])
  })
  track(mount(Page, { attachTo: document.body }))
  const button = (name: string) =>
    [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent === name)
  return { shown, button }
}

describe('useFocusKept', () => {
  it('the scene takes the focused button away: the shell’s place holds it, the games take it back', async () => {
    const { shown, button } = setup()
    button('Choose a folder')!.focus()
    shown.value = 'scan'
    await settle()
    expect(document.activeElement).toBe(button('Library'))
    shown.value = 'games'
    await settle()
    expect(document.activeElement).toBe(button('Pocket Quest'))
  })

  it('the search ending with nothing found: the empty state’s button again', async () => {
    const { shown, button } = setup()
    button('Choose a folder')!.focus()
    shown.value = 'scan'
    await settle()
    shown.value = 'empty'
    await settle()
    expect(document.activeElement).toBe(button('Choose a folder'))
  })

  it('a focus the user moved elsewhere stays there', async () => {
    const { shown } = setup()
    const elsewhere = document.createElement('button')
    document.body.append(elsewhere)
    try {
      elsewhere.focus()
      shown.value = 'scan'
      await settle()
      shown.value = 'games'
      await settle()
      expect(document.activeElement).toBe(elsewhere)
    } finally {
      elsewhere.remove()
    }
  })
})
