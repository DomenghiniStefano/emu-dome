import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { errorText } from '@/i18n/labels'
import { setErrorSink } from '@/lib/errors'
import ToastStack from '@/components/toasts/ToastStack.vue'
import { ToastKind } from '@/components/toasts/toasts'
import { createToasts, provideToasts, useErrorSink, useToasts, type Toasts } from './useToasts'

vi.mock('@/emu', () => ({ emu: {} }))

afterEach(() => {
  setErrorSink(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Mounts `child` under a root that provides `toasts`, as App.vue does. */
function under(toasts: Toasts, child: () => void, extra?: () => ReturnType<typeof h>) {
  const Child = defineComponent({
    setup() {
      child()
      return () => h('div')
    },
  })
  return mount(
    defineComponent({
      setup() {
        provideToasts(toasts)
        return () => h('div', [h(Child), extra?.()])
      },
    }),
    { global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } } },
  )
}

describe('the toasts', () => {
  it('a toast pushed before the host is mounted shows once it is, with its full time', async () => {
    vi.useFakeTimers()
    const toasts = createToasts()
    toasts.notify('early')
    vi.advanceTimersByTime(10_000)
    expect(toasts.list.value.map(t => t.text)).toEqual(['early'])

    const w = under(
      toasts,
      () => {},
      () => h(ToastStack, { game: null }),
    )
    await w.vm.$nextTick()
    // Handed to the Snackbar host: out of the list, on screen for 4 s from now.
    expect(toasts.list.value).toHaveLength(0)
    expect(w.text()).toContain('early')
    vi.advanceTimersByTime(3_999)
    await w.vm.$nextTick()
    expect(w.text()).toContain('early')
    vi.advanceTimersByTime(1)
    await w.vm.$nextTick()
    expect(w.text()).not.toContain('early')
    w.unmount()
  })

  it('one at a time: the next waits; an error without a retry leaves after 8 s, in game too', async () => {
    vi.useFakeTimers()
    const toasts = createToasts()
    const w = under(
      toasts,
      () => {},
      () => h(ToastStack, { game: 'gba:01' }),
    )
    await w.vm.$nextTick()
    toasts.fail('Save failed')
    toasts.notify('Slot 2 loaded')
    await w.vm.$nextTick()
    expect(w.text()).toContain('Save failed')
    expect(w.text()).not.toContain('Slot 2 loaded')
    vi.advanceTimersByTime(7_999)
    await w.vm.$nextTick()
    expect(w.text()).toContain('Save failed')
    vi.advanceTimersByTime(1)
    await w.vm.$nextTick()
    expect(w.text()).not.toContain('Save failed')
    expect(w.text()).toContain('Slot 2 loaded')
    w.unmount()
  })

  it('a toast about a game goes, shown or waiting, when that game closes (rule 7)', async () => {
    vi.useFakeTimers()
    const toasts = createToasts()
    const open = ref<string | null>('gba:01')
    const w = under(
      toasts,
      () => {},
      () => h(ToastStack, { game: open.value }),
    )
    await w.vm.$nextTick()
    const undo = vi.fn()
    toasts.notify('Screenshot saved', {
      action: { label: 'Use as cover', run: () => {} },
      game: 'gba:01',
    })
    toasts.notify('Slot 2 loaded', { action: { label: 'Undo', run: undo }, game: 'gba:01' })
    toasts.notify('Controller connected')
    await w.vm.$nextTick()
    expect(w.text()).toContain('Screenshot saved')
    open.value = null
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    // Both of the closed game's went; the next one, about no game, shows.
    expect(w.text()).not.toContain('Screenshot saved')
    expect(w.text()).toContain('Controller connected')
    vi.advanceTimersByTime(10_000)
    await w.vm.$nextTick()
    expect(w.text()).not.toContain('Slot 2 loaded')
    // One pushed for a game no longer open never shows.
    toasts.notify('Slot 3 loaded', { action: { label: 'Undo', run: undo }, game: 'gba:01' })
    await w.vm.$nextTick()
    expect(w.text()).not.toContain('Slot 3 loaded')
    expect(undo).not.toHaveBeenCalled()
    w.unmount()
  })

  it('a component below the provider tells the user without an emit', () => {
    const toasts = createToasts()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    under(toasts, () => {
      useToasts().notify('hello')
      useErrorSink()({ code: 'noGame' })
    })
    expect(toasts.list.value.map(t => [t.text, t.kind])).toEqual([
      ['hello', ToastKind.Info],
      [errorText({ code: 'noGame' }), ToastKind.Error],
    ])
    expect(console.error).toHaveBeenCalledWith({ code: 'noGame' })
  })

  it('with no provider, an error still reaches the app-wide sink and useToasts says so', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const sink = vi.fn()
    setErrorSink(sink)
    let thrown: unknown = null
    mount(
      defineComponent({
        setup() {
          useErrorSink()({ code: 'noGame' })
          try {
            useToasts()
          } catch (e) {
            thrown = e
          }
          return () => h('div')
        },
      }),
    )
    expect(sink).toHaveBeenCalledWith({ code: 'noGame' })
    expect(thrown).toBeInstanceOf(Error)
  })

  it('dismiss takes one toast away', () => {
    const toasts = createToasts()
    toasts.notify('a')
    toasts.notify('b')
    const first = toasts.list.value[0]
    if (first) toasts.dismiss(first.id)
    expect(toasts.list.value.map(t => t.text)).toEqual(['b'])
  })
})
