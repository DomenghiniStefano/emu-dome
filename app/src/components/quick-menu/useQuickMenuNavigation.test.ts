import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useQuickMenuNavigation } from './useQuickMenuNavigation'
import { FocusMark, QuickMenuView, openerMark } from './view'

// The first level as its own component, unmounted while a page shows (as the menu's body is), so
// a control remembered as an element is detached by the time back runs.
const Home = defineComponent({
  emits: ['open'],
  setup(_, { emit }) {
    return () => [
      h('button', {
        id: 'screens',
        ...openerMark(QuickMenuView.Screens),
        onClick: (e: Event) => emit('open', QuickMenuView.Screens, e),
      }),
      h('button', {
        id: 'slots',
        ...openerMark(QuickMenuView.Slots),
        onClick: (e: Event) => emit('open', QuickMenuView.Slots, e),
      }),
      h('button', {
        id: 'touch',
        ...openerMark(QuickMenuView.TouchEditor),
        onClick: (e: Event) => emit('open', QuickMenuView.TouchEditor, e),
      }),
      // An opener without the mark: nothing to find again, so back lands on the chosen slot.
      h('button', {
        id: 'unmarked',
        onClick: (e: Event) => emit('open', QuickMenuView.Rewind, e),
      }),
      h('button', { id: 'chosen', [FocusMark.ChosenSlot]: '' }),
    ]
  },
})

// A stand-in menu: the first level, and per page a marked control or only the back arrow, as
// the real parts render them.
function harness() {
  const resume = vi.fn()
  const home = vi.fn()
  let nav!: ReturnType<typeof useQuickMenuNavigation>
  const Menu = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      nav = useQuickMenuNavigation(root, { resume, home })
      return () =>
        h('section', { ref: root }, [
          nav.view.value === QuickMenuView.Home
            ? h(Home, { onOpen: (v: QuickMenuView, e: Event) => nav.open(v, e) })
            : [
                h('button', { id: 'back', [FocusMark.Back]: '' }),
                nav.view.value === QuickMenuView.Screens
                  ? [
                      h('button', { id: 'first-pick', [FocusMark.SubInitial]: '' }),
                      h('button', {
                        id: 'touch-edit',
                        ...openerMark('touch-edit'),
                        onClick: (e: Event) => nav.open(QuickMenuView.TouchEditor, e),
                      }),
                    ]
                  : null,
              ],
        ])
    },
  })
  const wrapper = mount(Menu, { attachTo: document.body })
  return { wrapper, nav: () => nav, resume, home }
}

const focused = () => document.activeElement?.id
const settle = async () => {
  await nextTick()
  await nextTick()
}

let mounted: VueWrapper | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('quick menu navigation', () => {
  it('opens a page on its marked control, else on its back arrow', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    await wrapper.find('#screens').trigger('click')
    await nextTick()
    expect(focused()).toBe('first-pick')
    nav().back()
    await settle()
    await wrapper.find('#slots').trigger('click')
    await nextTick()
    expect(focused()).toBe('back')
  })

  it('in a marked group of choices focuses the chosen one, not the group itself', async () => {
    const root = ref<HTMLElement | null>(null)
    let nav!: ReturnType<typeof useQuickMenuNavigation>
    mounted = mount(
      defineComponent({
        setup() {
          nav = useQuickMenuNavigation(root, { resume: vi.fn(), home: vi.fn() })
          return () =>
            h('section', { ref: root }, [
              h('div', { [FocusMark.SubInitial]: '' }, [
                h('div', { role: 'radiogroup', tabindex: '0' }, [
                  h('button', { id: 'a', role: 'radio', 'aria-checked': 'false' }),
                  h('button', { id: 'b', role: 'radio', 'aria-checked': 'true' }),
                ]),
              ]),
            ])
        },
      }),
      { attachTo: document.body },
    )
    nav.focusPage()
    expect(focused()).toBe('b')
  })

  it('says where each page comes from: in place on opening, forward, then back', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    expect(nav().direction.value).toBe(0)
    nav().open(QuickMenuView.Screens, null)
    expect(nav().direction.value).toBe(1)
    nav().back()
    expect(nav().direction.value).toBe(-1)
    await nextTick()
  })

  it('goes back one level and gives the focus to the card that opened the page', async () => {
    const { wrapper, nav, home } = harness()
    mounted = wrapper
    const before = wrapper.find('#screens').element
    await wrapper.find('#screens').trigger('click')
    await nextTick()
    expect(before.isConnected).toBe(false)
    nav().back()
    await settle()
    expect(nav().view.value).toBe(QuickMenuView.Home)
    expect(home).toHaveBeenCalledOnce()
    const after = wrapper.find('#screens').element
    expect(after).not.toBe(before)
    expect(document.activeElement).toBe(after)
  })

  it('closes the touch editor opened from the first level back onto the first level', async () => {
    const { wrapper, nav, home } = harness()
    mounted = wrapper
    await wrapper.find('#touch').trigger('click')
    expect(nav().view.value).toBe(QuickMenuView.TouchEditor)
    nav().back()
    await settle()
    expect(nav().view.value).toBe(QuickMenuView.Home)
    expect(home).toHaveBeenCalledOnce()
    expect(focused()).toBe('touch')
  })

  it('closes the touch editor opened from «Schermi e immagine» back onto that page', async () => {
    const { wrapper, nav, home } = harness()
    mounted = wrapper
    await wrapper.find('#screens').trigger('click')
    await nextTick()
    await wrapper.find('#touch-edit').trigger('click')
    expect(nav().view.value).toBe(QuickMenuView.TouchEditor)
    nav().back()
    await settle()
    expect(nav().view.value).toBe(QuickMenuView.Screens)
    expect(focused()).toBe('touch-edit')
    expect(home).not.toHaveBeenCalled()
    nav().back()
    await settle()
    expect(nav().view.value).toBe(QuickMenuView.Home)
    expect(focused()).toBe('screens')
  })

  it('comes back to an opener named by its id when the press is not at hand', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    nav().open(QuickMenuView.Slots, QuickMenuView.Slots)
    await nextTick()
    nav().back()
    await settle()
    expect(focused()).toBe('slots')
  })

  it('lands on the chosen slot when the opener has no mark', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    await wrapper.find('#unmarked').trigger('click')
    await nextTick()
    nav().back()
    await settle()
    expect(focused()).toBe('chosen')
  })

  it('goes back from a page opened with no control onto the chosen slot', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    await wrapper.find('#screens').trigger('click')
    await nextTick()
    nav().back()
    await settle()
    nav().open(QuickMenuView.Slots, null)
    await nextTick()
    nav().back()
    await settle()
    expect(focused()).toBe('chosen')
  })

  it('resumes the game from the first level', () => {
    const { wrapper, nav, resume } = harness()
    mounted = wrapper
    nav().back()
    expect(resume).toHaveBeenCalledOnce()
  })

  it('focuses the chosen slot when the menu opens without «Riprendi»', async () => {
    const { wrapper, nav } = harness()
    mounted = wrapper
    await nav().focusChosenSlot()
    expect(focused()).toBe('chosen')
  })
})
