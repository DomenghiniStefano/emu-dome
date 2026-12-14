// A button whose action is running (`loading`): it says so, a press is dropped (never queued),
// and it keeps the focus and its place in the controller's path (not `disabled`).
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CloudUpload } from '@lucide/vue'
import Button from './Button.vue'

let wrapper: ReturnType<typeof mount> | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function button(props: Record<string, unknown>, onClick = vi.fn()) {
  wrapper = mount(Button, {
    props: { icon: CloudUpload, label: 'Upload', ...props },
    attrs: { onClick },
    attachTo: document.body,
  })
  return { el: wrapper.get('button').element, onClick }
}

describe('Button loading', () => {
  it('drops a press while loading and takes it again once done', async () => {
    const { el, onClick } = button({ loading: true })
    el.click()
    expect(onClick).not.toHaveBeenCalled()
    await wrapper?.setProps({ loading: false })
    el.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('says it is busy and stays focusable, not disabled', () => {
    const { el } = button({ loading: true })
    expect(el.getAttribute('aria-busy')).toBe('true')
    expect(el.hasAttribute('disabled')).toBe(false)
    expect(el.getAttribute('aria-disabled')).toBeNull()
    el.focus()
    expect(document.activeElement).toBe(el)
  })

  it('draws the turning circle in place of its icon, its name unchanged', () => {
    const { el } = button({ loading: true })
    expect(el.querySelectorAll('svg')).toHaveLength(1)
    expect(el.querySelector('svg')?.getAttribute('class')).toContain('animate-legacy-busy-spin')
    expect(el.getAttribute('aria-label')).toBe('Upload')
  })

  it('a button with words and no icon gets the circle before them', () => {
    wrapper = mount(Button, {
      props: { loading: true },
      slots: { default: () => 'Sign out' },
    })
    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.text()).toBe('Sign out')
  })

  it('without loading it has no busy mark', () => {
    const { el } = button({})
    expect(el.getAttribute('aria-busy')).toBeNull()
    expect(el.querySelector('svg')?.getAttribute('class') ?? '').not.toContain(
      'animate-legacy-busy-spin',
    )
  })
})
