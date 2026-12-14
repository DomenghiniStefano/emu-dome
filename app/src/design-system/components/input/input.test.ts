import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import Input from './Input.vue'
import InputAction from './InputAction.vue'
import { InputType } from './variants'

useNavHarness()

describe('Input', () => {
  it('passes the caller attributes to the native input and keeps the model', async () => {
    const w = track(
      mount(Input, {
        props: {
          modelValue: 'Pocket',
          'onUpdate:modelValue': (v: string) => w.setProps({ modelValue: v }),
        },
        attrs: { id: 'name', placeholder: 'How to call it' },
      }),
    )
    const input = w.get('input')
    expect(input.attributes('id')).toBe('name')
    expect(input.attributes('placeholder')).toBe('How to call it')
    await input.setValue('Pocket Quest')
    expect(w.props('modelValue')).toBe('Pocket Quest')
  })

  it('disabled: the native input is disabled, so nav.ts skips it', async () => {
    const root = await scope(() => [h(Input, { disabled: true }), h('button', 'After')])
    expect(root.querySelector('input')!.disabled).toBe(true)
    expect(document.activeElement).toBe(root.querySelector('button'))
  })

  it('a search with text: «Cancella» empties it and gives the focus back to the input', async () => {
    const text = ref('pocket')
    const root = await scope(() => [
      h(Input, {
        type: InputType.Search,
        clearLabel: 'Clear',
        modelValue: text.value,
        'onUpdate:modelValue': (v: string) => (text.value = v),
      }),
    ])
    const clear = root.querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
    clear.click()
    await nextTick()
    expect(text.value).toBe('')
    expect(document.activeElement).toBe(root.querySelector('input'))
    expect(root.querySelector('button[aria-label="Clear"]')).toBeNull()
  })

  it('a search with text: Esc empties it and goes no further', async () => {
    const text = ref('pocket')
    const page = vi.fn()
    window.addEventListener('keydown', page)
    const root = await scope(() => [
      h(Input, {
        type: InputType.Search,
        clearLabel: 'Clear',
        modelValue: text.value,
        'onUpdate:modelValue': (v: string) => (text.value = v),
      }),
    ])
    root.querySelector('input')!.focus()
    key('Escape')
    expect(text.value).toBe('')
    expect(page).not.toHaveBeenCalled()
    await nextTick()
    key('Escape')
    expect(page).toHaveBeenCalledTimes(1)
    window.removeEventListener('keydown', page)
  })
})

describe('InputAction', () => {
  it('reached and confirmed by the controller; unavailable, skipped and inert', async () => {
    const prev = vi.fn()
    const next = vi.fn()
    const root = await scope(() => [
      h(
        Input,
        { modelValue: 'Fit', 'aria-label': 'Size' },
        {
          before: () =>
            h(InputAction, { icon: ChevronLeft, label: 'Previous', disabled: true, onClick: prev }),
          default: () => h(InputAction, { icon: ChevronRight, label: 'Next', onClick: next }),
        },
      ),
    ])
    const [p, n] = root.querySelectorAll<HTMLElement>('button')
    const input = root.querySelector('input')!
    place(p!, 0, 0)
    place(input, 20, 0)
    place(n!, 40, 0)
    expect(p!.getAttribute('aria-disabled')).toBe('true')
    p!.click()
    expect(prev).not.toHaveBeenCalled()
    n!.focus()
    dispatchNav('confirm')
    expect(next).toHaveBeenCalledTimes(1)
    dispatchNav('left')
    expect(document.activeElement).toBe(input)
  })
})
