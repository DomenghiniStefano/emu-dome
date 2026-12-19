import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import type { PadFamily } from '@/emu'
import { useOverviewBindings } from './useOverviewBindings'

const bindings = vi.hoisted(() => vi.fn())
vi.mock('@/emu', () => ({ emu: { controls: { bindings } } }))

/** An answer that the test resolves when it wants. */
function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>(r => (resolve = r))
  return { promise, resolve }
}
const answer = (source: string) => ({
  remap: [{ button: 'a', source, default: source, changed: false }],
  combos: [],
  modifier: 'l3',
})

describe('useOverviewBindings', () => {
  it('drops the older controller’s answer after a fast switch', async () => {
    const first = deferred<ReturnType<typeof answer>>()
    const second = deferred<ReturnType<typeof answer>>()
    bindings.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const family = ref<PadFamily>('xbox')
    let state!: ReturnType<typeof useOverviewBindings>
    mount(
      defineComponent({
        setup() {
          state = useOverviewBindings(family)
          return () => null
        },
      }),
    )
    family.value = 'playstation'
    await nextTick()
    expect(bindings.mock.calls.map(c => c[0])).toEqual(['xbox', 'playstation'])

    second.resolve(answer('east'))
    await second.promise
    await nextTick()
    first.resolve(answer('south'))
    await first.promise
    await nextTick()
    expect(state.remap.value.map(r => r.source)).toEqual(['east'])
  })
})
