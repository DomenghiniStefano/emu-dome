import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import type { VideoMode } from '@/emu'
import { NO_INSET } from './inset'
import { useScreenTouch } from './useScreenTouch'

const bridge = vi.hoisted(() => ({ pointer: vi.fn(() => Promise.resolve()) }))
vi.mock('@/emu', () => ({ emu: { pointer: bridge.pointer } }))

describe('useScreenTouch', () => {
  afterEach(() => {
    delete document.documentElement.dataset.stylus
    bridge.pointer.mockClear()
  })

  it('turns the page’s own gestures off only while the DS screen takes the stylus', () => {
    const active = ref(false)
    const scope = effectScope()
    scope.run(() =>
      useScreenTouch(
        () => active.value,
        ref<VideoMode>('native'),
        () => NO_INSET,
      ),
    )
    const stylus = () => 'stylus' in document.documentElement.dataset
    expect(stylus()).toBe(false)
    active.value = true
    return Promise.resolve().then(() => {
      expect(stylus()).toBe(true)
      active.value = false
      return Promise.resolve().then(() => {
        expect(stylus()).toBe(false)
        active.value = true
        return Promise.resolve().then(() => {
          scope.stop()
          expect(stylus()).toBe(false)
        })
      })
    })
  })
})
