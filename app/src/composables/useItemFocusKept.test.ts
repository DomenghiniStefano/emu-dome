// The focus kept in a list whose items leave, move or change their control.
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, useTemplateRef } from 'vue'
import { useItemFocusKept } from './useItemFocusKept'

interface Row {
  id: string
  /** Its control, by name: another name is another element. */
  control: string
}

enableAutoUnmount(afterEach)

/** Two lists, as the Library's «Solo su Google Drive» under the games. */
async function lists(drive: string[], here: string[] = []) {
  const rows = (ids: string[]) => ids.map(id => ({ id, control: 'download' }))
  const above = ref<Row[]>(rows(here))
  const below = ref<Row[]>(rows(drive))
  const list = (name: string, items: Row[]) =>
    h(
      'ul',
      { key: name },
      items.map(r =>
        h('li', { key: r.id, 'data-item': r.id }, [
          h('button', { key: r.control, 'data-at': `${name}:${r.id}:${r.control}` }, r.control),
        ]),
      ),
    )
  mount(
    defineComponent(() => {
      useItemFocusKept(useTemplateRef<HTMLElement>('page'), 'data-item')
      return () =>
        h('div', { ref: 'page' }, [
          h('button', { 'data-at': 'first' }, 'first'),
          list('here', above.value),
          below.value.length ? list('drive', below.value) : null,
        ])
    }),
    { attachTo: document.body },
  )
  await nextTick()
  const focus = (at: string) => document.querySelector<HTMLElement>(`[data-at="${at}"]`)!.focus()
  const settle = async () => {
    await nextTick()
    await new Promise(r => setTimeout(r, 0))
  }
  const focused = () => document.activeElement?.getAttribute('data-at')
  return { above, below, focus, settle, focused }
}

describe('useItemFocusKept', () => {
  it('goes to the item that followed, else the one before', async () => {
    const l = await lists(['a', 'b', 'c'])
    l.focus('drive:b:download')
    l.below.value = l.below.value.filter(r => r.id !== 'b')
    await l.settle()
    expect(l.focused()).toBe('drive:c:download')
    l.below.value = l.below.value.filter(r => r.id !== 'c')
    await l.settle()
    expect(l.focused()).toBe('drive:a:download')
  })

  it('follows the game where it went once its list is gone', async () => {
    const l = await lists(['b'], ['a'])
    l.focus('drive:b:download')
    l.above.value = [...l.above.value, l.below.value[0]!]
    l.below.value = []
    await l.settle()
    expect(l.focused()).toBe('here:b:download')
  })

  it('takes the control that replaced the one focused', async () => {
    const l = await lists(['a', 'b'])
    l.focus('drive:b:download')
    l.below.value = [l.below.value[0]!, { id: 'b', control: 'menu' }]
    await l.settle()
    expect(l.focused()).toBe('drive:b:menu')
  })

  it('stays with an item that moved', async () => {
    const l = await lists(['a', 'b'])
    l.focus('drive:a:download')
    l.below.value = [...l.below.value].reverse()
    await l.settle()
    expect(l.focused()).toBe('drive:a:download')
  })

  it('leaves a focus that was not in an item', async () => {
    const l = await lists(['a'])
    l.focus('first')
    l.below.value = []
    await l.settle()
    expect(l.focused()).toBe('first')
  })
})
