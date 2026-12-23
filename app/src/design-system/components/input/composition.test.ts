// The text follows the field while a phone's keyboard composes (Trello #169). Android's keyboards
// type into a composition (the underlined word) and mark a word typed earlier as composing again
// when the caret reaches it; a search field's «×» then empties the field with an `input` event
// that is not part of the composition, and no `compositionend` comes. The text must follow it:
// the settings search once kept «elimina» behind an empty field.
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useNavHarness } from '@/design-system/components/navHarness'
import Input from './Input.vue'
import TextArea from './TextArea.vue'
import { InputType } from './variants'

useNavHarness()

let wrapper: ReturnType<typeof mount> | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function field(start: string) {
  const text = ref(start)
  wrapper = mount(Input, {
    props: {
      modelValue: text.value,
      'onUpdate:modelValue': (v: string | undefined) => {
        text.value = v ?? ''
        void wrapper?.setProps({ modelValue: text.value })
      },
      type: InputType.Search,
    },
    attachTo: document.body,
  })
  const el = wrapper.get('input').element
  return { el, text }
}

/** The keyboard composing `value` (as Chromium fires it: `isComposing` set). */
function compose(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value
  el.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      isComposing: true,
      inputType: 'insertCompositionText',
    }),
  )
}

describe('Input while a keyboard composes', () => {
  it('follows the search field emptied by its «×» while a word is composing', () => {
    const { el, text } = field('elimina')
    // Gboard marks the word at the caret as composing again.
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    compose(el, 'elimina')
    // The «×»: the field emptied, a plain `input`, no `compositionend`.
    el.value = ''
    el.dispatchEvent(new Event('input', { bubbles: true }))
    expect(text.value).toBe('')
  })

  it('waits for the end of a composition before taking its text', () => {
    const { el, text } = field('')
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    compose(el, 'tem')
    expect(text.value).toBe('')
    compose(el, 'tema')
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'tema' }))
    expect(text.value).toBe('tema')
  })

  it('takes typed text at once', () => {
    const { el, text } = field('')
    el.value = 'JIT'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }))
    expect(text.value).toBe('JIT')
  })
})

describe('TextArea while a keyboard composes', () => {
  it('waits for the end of a composition, then follows a plain input', () => {
    const text = ref('')
    wrapper = mount(TextArea, {
      props: {
        modelValue: text.value,
        'onUpdate:modelValue': (v: string | undefined) => {
          text.value = v ?? ''
          void wrapper?.setProps({ modelValue: text.value })
        },
      },
      attachTo: document.body,
    })
    const el = wrapper.get('textarea').element
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    compose(el, 'ABC')
    expect(text.value).toBe('')
    el.value = ''
    el.dispatchEvent(new Event('input', { bubbles: true }))
    expect(text.value).toBe('')
    el.value = 'ABCD'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    expect(text.value).toBe('ABCD')
  })
})
