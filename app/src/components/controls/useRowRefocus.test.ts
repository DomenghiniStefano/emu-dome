import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useRowRefocus } from './useRowRefocus'

// C02 under «Mostra solo le modificate»: the focused row leaves the table, the focus goes to its
// neighbour, or to the switch when none is left; a focus elsewhere is never taken.
const rows = ref<string[]>([])
let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function table(initial: string[]) {
  rows.value = initial
  wrapper = mount(
    defineComponent({
      setup() {
        const root = ref<HTMLElement | null>(null)
        const tableEl = ref<HTMLElement | null>(null)
        useRowRefocus(
          rows,
          r => r,
          tableEl,
          () => root.value?.querySelector<HTMLElement>('#switch'),
        )
        return () =>
          h('div', { ref: root }, [
            h('button', { id: 'switch' }),
            h('button', { id: 'bar' }),
            h(
              'div',
              { ref: tableEl },
              rows.value.map(r =>
                h('div', { key: r, 'data-slot': 'ed-bind' }, [
                  h('button', { id: r, 'data-slot': 'ed-capture' }),
                ]),
              ),
            ),
          ])
      },
    }),
    { attachTo: document.body },
  )
}
const focusOn = (id: string) => document.getElementById(id)!.focus()
const settle = async () => {
  await nextTick()
  await nextTick()
}

describe('useRowRefocus', () => {
  it('gives the focus to the next row when the focused one leaves', async () => {
    table(['a', 'b', 'c'])
    focusOn('b')
    rows.value = ['a', 'c']
    await settle()
    expect(document.activeElement?.id).toBe('c')
  })

  it('takes the row before at the end, the switch when none is left', async () => {
    table(['a', 'b'])
    focusOn('b')
    rows.value = ['a']
    await settle()
    expect(document.activeElement?.id).toBe('a')
    rows.value = []
    await settle()
    expect(document.activeElement?.id).toBe('switch')
  })

  it('leaves a focus outside the table where it is', async () => {
    table(['a', 'b'])
    focusOn('bar')
    rows.value = ['b']
    await settle()
    expect(document.activeElement?.id).toBe('bar')
  })
})
