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

  it('shows no indicator row when there is nothing to say', async () => {
    const root = await scope(() => [h(GameHud, {})])
    expect(root.querySelector('[data-slot="ed-hud"]')).toBeNull()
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
