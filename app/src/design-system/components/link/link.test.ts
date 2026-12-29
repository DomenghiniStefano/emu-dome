import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, track, useNavHarness } from '@/design-system/components/navHarness'
import Link from './Link.vue'
import { LinkPlacement } from './variants'

useNavHarness()

describe('Link', () => {
  it('is a button nav.ts reaches and confirms', async () => {
    const go = vi.fn()
    const root = await scope(() => [h(Link, { onClick: go }, () => 'Help')])
    expect(document.activeElement).toBe(root.querySelector('button'))
    dispatchNav('confirm')
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('unavailable: a press reaches no listener', async () => {
    const go = vi.fn()
    const root = await scope(() => [h(Link, { disabled: true, onClick: go }, () => 'Help')])
    root.querySelector('button')!.click()
    expect(go).not.toHaveBeenCalled()
  })

  it('standalone carries its arrow, inline does not', () => {
    const w = track(mount(Link, { props: { placement: LinkPlacement.Standalone } }))
    expect(w.find('svg').exists()).toBe(true)
    const inline = track(mount(Link))
    expect(inline.find('svg').exists()).toBe(false)
  })

  it('Ridisegno 2 · 02: its icon is 16 on the phone; on its own it is a Low pill in TV, in a sentence not', () => {
    const w = track(mount(Link, { props: { placement: LinkPlacement.Standalone } }))
    expect(w.find('svg').classes()).toContain('touch:size-4')
    expect(w.classes()).toEqual(expect.arrayContaining(['tv:rounded-full', 'tv:no-underline']))
    expect(track(mount(Link)).classes()).not.toContain('tv:rounded-full')
  })
})
