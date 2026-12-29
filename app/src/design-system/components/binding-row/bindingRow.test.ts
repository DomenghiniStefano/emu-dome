import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import {
  key,
  nextMillisecond,
  place,
  scope,
  useNavHarness,
} from '@/design-system/components/navHarness'
import { Kbd } from '@/design-system/components/kbd'
import BindingGroup from './BindingGroup.vue'
import BindingHead from './BindingHead.vue'
import BindingRow from './BindingRow.vue'
import { BindingHeadKind } from './variants'

useNavHarness()

const field = (root: HTMLElement, i = 0) =>
  root.querySelectorAll<HTMLElement>('[data-slot="ed-capture"]')[i]!
const buttonNamed = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === name)!

describe('BindingRow', () => {
  it('A on the key starts the listening; listening, Esc aborts and the line says how', async () => {
    const listening = ref(false)
    let aborted = 0
    const root = await scope(() => [
      h(
        BindingRow,
        {
          title: 'Start',
          listening: listening.value,
          countdown: 4,
          onCapture: () => (listening.value = true),
          onAbort: () => {
            aborted++
            listening.value = false
          },
        },
        () => h(Kbd, () => 'Enter'),
      ),
    ])
    expect(document.activeElement).toBe(field(root))
    dispatchNav('confirm')
    await nextTick()
    expect(listening.value).toBe(true)
    expect(root.querySelector('[data-slot="ed-setting__origin"]')!.textContent).toBe(
      'Esc to cancel',
    )
    expect(root.querySelector('[aria-live="polite"]')!.textContent).toBe(
      'Listening. Press a button or a key',
    )
    key('Escape')
    await nextTick()
    expect(aborted).toBe(1)
    expect(root.querySelector('[data-slot="ed-setting__origin"]')).toBeNull()
    expect(root.querySelector('[aria-live="polite"]')!.textContent).toBe('')
  })

  it('on a controller the listening is cancelled with the back button held', async () => {
    const root = await scope(() => [
      h(BindingRow, { title: 'Start', listening: true, controller: true }),
      h(BindingRow, { title: 'Select', listening: true, controller: true, cancelKey: 'A' }),
    ])
    expect(
      [...root.querySelectorAll('[data-slot="ed-setting__origin"]')].map(e => e.textContent),
    ).toEqual(['Hold B to cancel', 'Hold A to cancel'])
  })

  it('the field is named by the row and its content, described by its states', async () => {
    const root = await scope(() => [
      h(
        BindingRow,
        { title: 'B', where: 'below', modified: true, warning: 'L is also used by Select.' },
        () => h(Kbd, () => 'A'),
      ),
    ])
    const f = field(root)
    const names = f.getAttribute('aria-labelledby')!.split(' ')
    expect(names.map(id => document.getElementById(id)!.textContent!.trim())).toEqual([
      'B',
      'Abelow',
    ])
    const described = f.getAttribute('aria-describedby')!.split(' ')
    expect(described.map(id => document.getElementById(id)!.textContent!.trim())).toEqual([
      'Changed',
      'L is also used by Select.',
      'Reset',
    ])
    expect(f.dataset.state).toBe('conflict')
  })

  it('a line under the name describes the field', async () => {
    const root = await scope(() => [
      h(BindingRow, { title: 'Open the quick menu', desc: 'The Home button works too.' }, () =>
        h(Kbd, () => 'Start'),
      ),
    ])
    const described = field(root).getAttribute('aria-describedby')!.split(' ')
    expect(described.map(id => document.getElementById(id)!.textContent!.trim())).toEqual([
      'The Home button works too.',
    ])
  })

  it('Reset is named for its row and emits reset', async () => {
    let reset = 0
    const root = await scope(() => [
      h(BindingRow, { title: 'B', modified: true, onReset: () => reset++ }),
    ])
    const button = buttonNamed(root, 'Reset')
    expect(button.getAttribute('aria-label')).toBe('Reset: B')
    button.click()
    expect(reset).toBe(1)
  })

  it('a row drawn with its Banner open does not take the focus at the mount', async () => {
    const root = await scope(() => [
      h('button', 'Before'),
      h(BindingRow, { title: 'Select', resolve: 'L is already used by L.' }, () =>
        h(Kbd, () => 'L'),
      ),
    ])
    await nextTick()
    await nextTick()
    expect(root.querySelector('[data-slot="ed-bind-resolve"]')).not.toBeNull()
    expect(document.activeElement).not.toBe(buttonNamed(root, 'Move here'))
    // The Banner has no title: no empty heading above its text.
    expect(root.querySelector('[data-slot="ed-banner__title"]')).toBeNull()
  })

  it('a key already used: the Banner takes the focus on «Move here»; a choice gives it back to the field', async () => {
    const resolve = ref<string | undefined>(undefined)
    const chosen: string[] = []
    const done = (c: string) => () => {
      chosen.push(c)
      resolve.value = undefined
    }
    const root = await scope(() => [
      h(
        BindingRow,
        {
          title: 'Select',
          resolve: resolve.value,
          onMove: done('move'),
          onSwap: done('swap'),
          onCancel: done('cancel'),
        },
        () => h(Kbd, () => 'L'),
      ),
    ])
    for (const [choice, name] of [
      ['move', 'Move here'],
      ['swap', 'Swap keys'],
      ['cancel', 'Cancel'],
    ] as const) {
      resolve.value = 'L is already used by L.'
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(buttonNamed(root, 'Move here'))
      expect(field(root).dataset.state).toBe('conflict')
      // The Banner was mounted again just now: a click in the same millisecond is dropped by Vue.
      nextMillisecond()
      buttonNamed(root, name).click()
      await nextTick()
      await nextTick()
      expect(chosen.at(-1)).toBe(choice)
      expect(root.querySelector('[data-slot="ed-bind-resolve"]')).toBeNull()
      expect(document.activeElement).toBe(field(root))
    }
  })

  it('«Coming soon»: the controller skips it, a press does not start the listening', async () => {
    let captured = 0
    const root = await scope(() => [
      h(BindingGroup, { label: 'Shortcuts' }, () => [
        h(BindingRow, { title: 'Save', onCapture: () => captured++ }, () => h(Kbd, () => 'F1')),
        h(BindingRow, { title: 'Rewind', soon: true, onCapture: () => captured++ }, () =>
          h(Kbd, () => 'F2'),
        ),
        h(BindingRow, { title: 'Load', onCapture: () => captured++ }, () => h(Kbd, () => 'F3')),
      ]),
    ])
    place(field(root, 0), 0, 0)
    place(field(root, 1), 0, 50)
    place(field(root, 2), 0, 100)
    expect(root.textContent).toContain('Coming soon')
    expect(field(root, 1).getAttribute('aria-disabled')).toBe('true')
    field(root, 1).click()
    expect(captured).toBe(0)
    field(root, 0).focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(field(root, 2))
  })

  it('a keyboard-only key is read, with no field; «DS and 3DS only» / «DS only» are badges', async () => {
    const root = await scope(() => [
      h(BindingRow, { title: 'Full screen', fixed: 'F11' }),
      h(BindingRow, { title: 'Close the lid', dsOnly: true }, () => h(Kbd, () => 'L3')),
      h(BindingRow, { title: 'Microphone', dsOnly: true, ndsOnly: true }, () => h(Kbd, () => 'R3')),
    ])
    expect(root.querySelectorAll('[data-slot="ed-capture"]')).toHaveLength(2)
    expect(root.querySelector('[data-slot="ed-bind-fixed"]')!.textContent).toBe('F11keyboard only')
    expect([...root.querySelectorAll('[data-slot="ed-badge"]')].map(b => b.textContent)).toEqual([
      'DS and 3DS only',
      'DS only',
    ])
  })
})

describe('BindingHead', () => {
  it('says the Kit pair of its kind', async () => {
    const root = await scope(() => [
      h(BindingHead, { kind: BindingHeadKind.Game }),
      h(BindingHead, { kind: BindingHeadKind.GameKeyboard }),
      h(BindingHead, { kind: BindingHeadKind.Shortcuts }),
    ])
    expect(
      [...root.querySelectorAll('[data-slot="ed-bind-head"]')].map(head =>
        [...head.children].map(c => c.textContent),
      ),
    ).toEqual([
      ['In the game', 'On the controller'],
      ['In the game', 'On the keyboard'],
      ['Action', 'Key'],
    ])
  })
})

describe('BindingRow in TV', () => {
  it('`initial` takes the first focus on its field; X resets a changed row, TV only', async () => {
    const reset = vi.fn()
    const root = await scope(() => [
      h(BindingRow, { title: 'A', modified: true, initial: true, onReset: reset }, () => 'B'),
    ])
    expect(document.activeElement).toBe(field(root))
    dispatchNav('more')
    expect(reset).not.toHaveBeenCalled()
    document.documentElement.dataset.layout = 'tv'
    try {
      dispatchNav('more')
      expect(reset).toHaveBeenCalledTimes(1)
    } finally {
      delete document.documentElement.dataset.layout
    }
  })
})
