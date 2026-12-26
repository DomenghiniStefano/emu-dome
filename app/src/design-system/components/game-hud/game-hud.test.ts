import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import GameHud from './GameHud.vue'

useNavHarness()

describe('GameHud', () => {
  it('announces speed and pause, never the frames per second', async () => {
    const root = await scope(() => [h(GameHud, { speed: '4×', paused: true, fps: '59,7 FPS' })])
    const status = root.querySelector('[role="status"]')
    expect(status?.textContent).toContain('4×')
    expect(status?.textContent).toContain('Paused')
    expect(status?.textContent).not.toContain('FPS')
    const fps = [...root.querySelectorAll('[aria-hidden="true"]')].find(el =>
      el.textContent?.includes('59,7 FPS'),
    )
    expect(fps).toBeDefined()
  })

  it('the first pause is said inside a region that was already there, empty', async () => {
    const paused = ref(false)
    const root = await scope(() => [h(GameHud, { paused: paused.value })])
    const status = root.querySelector('[role="status"]')
    expect(status).not.toBeNull()
    expect(status?.textContent?.trim()).toBe('')
    expect(root.querySelectorAll('[data-slot="ed-badge"]')).toHaveLength(0)
    paused.value = true
    await nextTick()
    // The same element: the text changes inside it, so the screen reader announces it.
    expect(root.querySelector('[role="status"]')).toBe(status)
    expect(status?.textContent).toContain('Paused')
  })

  it('the screen’s own indicators are announced with speed and pause', async () => {
    const root = await scope(() => [
      h(GameHud, { paused: true }, () => [h('span', '41 FPS of 60')]),
    ])
    expect(root.querySelector('[role="status"]')?.textContent).toContain('41 FPS of 60')
  })

  it('the indicators go over the game’s rectangle, the hint stays on the layer', async () => {
    const game = { left: '40px', top: '0px', width: '1200px', height: '800px' }
    const root = await scope(() => [h(GameHud, { paused: true, hint: ['Esc'], game })])
    const box = root.querySelector('[data-slot="ed-hud"]')?.parentElement
    expect(box?.style.left).toBe('40px')
    expect(box?.contains(root.querySelector('[aria-live="polite"]'))).toBe(false)
  })

  it('the speed goes in the box it is given, or is only announced when there is none', async () => {
    const speedAt = ref<Record<string, string> | null>({ left: '7px' })
    const root = await scope(() => [h(GameHud, { speed: '4×', speedAt: speedAt.value })])
    const box = root.querySelector<HTMLElement>('[data-slot="ed-hud-speed"]')!
    expect(box.getAttribute('role')).toBe('status')
    expect(box.style.left).toBe('7px')
    expect(root.querySelector('[data-slot="ed-hud"]')?.textContent).not.toContain('4×')
    speedAt.value = null
    await nextTick()
    expect(root.querySelector('[data-slot="ed-hud-speed"]')).toBe(box)
    expect(box.classList).toContain('sr-only')
    expect(box.textContent).toContain('4×')
  })

  it('the quick menu’s hint: its keys joined by «or», in a polite region, while it is asked for', async () => {
    const hint = ref<string[] | undefined>(['Esc', 'Home'])
    const root = await scope(() => [h(GameHud, { hint: hint.value })])
    const region = root.querySelector('[aria-live="polite"]')
    expect(region?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Esc or Home for the quick menu')
    expect(region?.querySelectorAll('kbd')).toHaveLength(2)
    hint.value = undefined
    await nextTick()
    expect(root.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBe('')
  })
})
