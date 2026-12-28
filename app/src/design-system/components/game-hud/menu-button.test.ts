import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import MenuButton from './MenuButton.vue'

useNavHarness()

describe('MenuButton (Ridisegno 2 · 10)', () => {
  it('on the computer a button named for what it does, with its key, that opens the menu', async () => {
    const w = track(mount(MenuButton, { props: { shortcut: 'Esc' } }))
    expect(w.element.tagName).toBe('BUTTON')
    expect(w.attributes('aria-label')).toBe('Open the quick menu')
    expect(w.attributes('aria-keyshortcuts')).toBe('Escape')
    await w.trigger('click')
    expect(w.emitted('open')).toHaveLength(1)
  })

  it('in TV a label only: no button, nothing for a screen reader to press', () => {
    const w = track(mount(MenuButton, { props: { tv: true } }))
    expect(w.find('button').exists()).toBe(false)
    expect(w.attributes('aria-hidden')).toBe('true')
  })
})
