import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { config } from '@vue/test-utils'
import { dispatchNav } from '@/nav'
import { i18n } from '@/i18n'
import { scope, useNavHarness, settle } from '@/design-system/components/navHarness'
import CheatsPanel from './CheatsPanel.vue'

const bridge = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  importFile: vi.fn(),
  check: vi.fn(),
  notify: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    cheats: { get: bridge.get, set: bridge.set, import: bridge.importFile, check: bridge.check },
  },
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: bridge.notify }),
  useErrorSink: () => bridge.failWith,
}))
const { touch } = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return { touch: ref(false) }
})
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: touch, portrait: touch }),
}))

const { mode } = await vi.hoisted(async () => {
  const { reactive } = await import('vue')
  return { mode: reactive({ tv: false }) }
})
vi.mock('@/composables/useUiMode', () => ({ uiMode: mode }))

useNavHarness()
beforeAll(() => {
  config.global.plugins = [...(config.global.plugins ?? []), i18n]
})
afterAll(() => {
  config.global.plugins = (config.global.plugins ?? []).filter(p => p !== i18n)
})

const one = { name: 'Infinite lives', code: '02000000 00000063', enabled: true, format: 'auto' }
const two = {
  name: 'Max money',
  code: '02000004 0000FFFF\n02000008 0000FFFF',
  enabled: false,
  format: 'auto',
}
const gba = ['auto', 'gameShark', 'actionReplay', 'codeBreaker']

/** False: the panel is taken away (the tab or the details closed). */
const visible = ref(true)
async function show(titled = true) {
  const root = await scope(() =>
    visible.value ? [h(CheatsPanel, { gameId: 'gba:abc' as never, titled })] : [],
  )
  await settle()
  return root
}
const buttons = (within: ParentNode, text: string) =>
  [...within.querySelectorAll<HTMLElement>('button')].filter(b => b.textContent?.trim() === text)
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-item="cheat"]')]
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')

/** Opens a row's «…» with Start (nav.ts's `more`) and chooses its item `n` (0 Edit, 1 Delete). */
async function choose(row: HTMLElement, n: number) {
  row.querySelector<HTMLElement>('[role="switch"]')!.focus()
  dispatchNav('more')
  await settle()
  document.querySelectorAll<HTMLElement>('[role="menuitem"]')[n]!.focus()
  dispatchNav('confirm')
  await settle()
}
/** Types into a field of the open Dialog, the way the keyboard does. */
function type(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  el.value = text
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeEach(() => {
  vi.clearAllMocks()
  visible.value = true
  touch.value = false
  mode.tv = false
  i18n.global.locale.value = 'en'
  bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [one, two] })
  bridge.check.mockResolvedValue([])
  bridge.set.mockImplementation(async (_id: string, list: unknown[]) => list)
})

describe('CheatsPanel, the details’ tab', () => {
  it('the sentence, the warning, a row per code with its lines', async () => {
    const root = await show()
    expect(root.textContent).toContain('Add and edit codes here.')
    expect(root.querySelector('[data-slot="ed-note"]')?.textContent).toContain('A cheat can spoil')
    expect(rows().map(r => r.textContent)).toEqual([
      expect.stringContaining('1 line'),
      expect.stringContaining('2 lines'),
    ])
    // On the desktop «Add a code» is at the block head's end (a03-104).
    expect(root.querySelector('[data-slot="ed-block__head"] [data-cheat-add]')).not.toBeNull()
    // Each switch is named by its row.
    const sw = rows()[0]!.querySelector('[role="switch"]')!
    expect(document.getElementById(sw.getAttribute('aria-labelledby')!)?.textContent).toBe(
      'Infinite lives',
    )
  })

  it('«Add a code»: unavailable until there is a code, then saved on, and said', async () => {
    await show()
    buttons(document, 'Add a code')[0]!.click()
    await settle()
    const d = dialog()!
    const add = () => buttons(d, 'Add')[0]!
    expect(add().getAttribute('aria-disabled')).toBe('true')
    add().click()
    await settle()
    expect(bridge.set).not.toHaveBeenCalled()
    expect(d.textContent).toContain(i18n.global.t('details.cheats.whyNoCode'))
    type(d.querySelector('input')!, ' Coins ')
    type(d.querySelector('textarea')!, '1111\n\n2222')
    await settle()
    add().click()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [
      one,
      two,
      { name: 'Coins', code: '1111\n2222', enabled: true, format: 'auto' },
    ])
    expect(bridge.notify).toHaveBeenLastCalledWith('Code added')
    expect(dialog()).toBeNull()
  })

  it('«…» › Edit: the Dialog holds the code, «Save» keeps its switch', async () => {
    await show()
    await choose(rows()[1]!, 0)
    const d = dialog()!
    expect(d.textContent).toContain('Edit the code')
    expect(d.querySelector('textarea')!.value).toBe(two.code)
    type(d.querySelector('input')!, 'Money')
    await settle()
    buttons(d, 'Save')[0]!.click()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, { ...two, name: 'Money' }])
    expect(bridge.notify).toHaveBeenLastCalledWith('Code edited')
  })

  it('«…» › Delete: gone, said, the focus on the code now in its place', async () => {
    await show()
    await choose(rows()[1]!, 1)
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one])
    expect(bridge.notify.mock.lastCall?.[0]).toBe('Code deleted')
    expect(rows()).toHaveLength(1)
    expect(document.activeElement).toBe(rows()[0]!.querySelector('[role="switch"]'))
  })

  it('«Undo» on the Snackbar puts the deleted code back, here or once the panel is gone', async () => {
    await show()
    await choose(rows()[0]!, 1)
    const [, options] = bridge.notify.mock.lastCall!
    expect(options.action.name).toBe('Put back the code Infinite lives')
    options.action.run()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, two])
    expect(rows()).toHaveLength(2)
    expect(bridge.notify).toHaveBeenLastCalledWith('Code put back')

    // The tab closed meanwhile: the backend gets the list itself.
    await choose(rows()[1]!, 1)
    const [, later] = bridge.notify.mock.lastCall!
    visible.value = false
    await settle()
    expect(rows()).toHaveLength(0)
    bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [one] })
    later.action.run()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, two])
    expect(bridge.notify).toHaveBeenLastCalledWith('Code put back')
  })

  it('«Undo» keeps what changed after the delete', async () => {
    await show()
    await choose(rows()[0]!, 1)
    const [, options] = bridge.notify.mock.lastCall!
    rows()[0]!.querySelector<HTMLElement>('[role="switch"]')!.click()
    await settle()
    options.action.run()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, { ...two, enabled: true }])

    // With the panel gone, the list is read again from the backend.
    await choose(rows()[0]!, 1)
    const [, later] = bridge.notify.mock.lastCall!
    visible.value = false
    await settle()
    const added = { ...one, name: 'Added since' }
    bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [added] })
    later.action.run()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, added])
  })

  it('the codes cannot be read: the error says so, the tab keeps its sentence', async () => {
    bridge.get.mockRejectedValue({ code: 'cheatsReadFailed' })
    const root = await show()
    expect(bridge.failWith).toHaveBeenCalled()
    expect(root.textContent).toContain('Add and edit codes here.')
  })

  it('a delete that fails says nothing (the error says itself)', async () => {
    await show()
    bridge.set.mockRejectedValueOnce({ code: 'cheatsWriteFailed' })
    await choose(rows()[0]!, 1)
    expect(bridge.notify).not.toHaveBeenCalled()
    expect(bridge.failWith).toHaveBeenCalled()
  })

  it('no code: the empty state with «Add a code»', async () => {
    bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [] })
    const root = await show()
    expect(root.querySelector('[data-slot="ed-empty"]')?.textContent).toContain('No cheat codes')
    expect(buttons(root, 'Add a code')).toHaveLength(1)
  })

  it('the first code added from the empty state: its switch takes the focus', async () => {
    bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [] })
    await show()
    buttons(document, 'Add a code')[0]!.click()
    await settle()
    const d = dialog()!
    type(d.querySelector('textarea')!, '1111')
    await settle()
    buttons(d, 'Add')[0]!.click()
    await settle()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(rows()[0]!.querySelector('[role="switch"]'))
  })

  it('the first codes imported from the empty state: the first one takes the focus', async () => {
    bridge.get.mockResolvedValue({ supported: true, formats: gba, cheats: [] })
    bridge.importFile.mockResolvedValue([one, two])
    await show()
    const imp = buttons(document, 'Import a .cht file')[0]!
    imp.focus()
    imp.click()
    await settle()
    expect(document.activeElement).toBe(rows()[0]!.querySelector('[role="switch"]'))
  })

  it('on the phone the Dialog takes the whole screen: «Add» in its head, no foot', async () => {
    touch.value = true
    const root = await show()
    // On the phone «Add a code» is under the list (a03-101).
    expect(root.querySelector('[data-slot="ed-block__head"] [data-cheat-add]')).toBeNull()
    buttons(document, 'Add a code')[0]!.click()
    await settle()
    const head = dialog()!.querySelector<HTMLElement>('[data-slot="ed-dialog__head"]')!
    expect(buttons(head, 'Add')).toHaveLength(1)
    expect(dialog()!.querySelector('[data-slot="ed-dialog__foot"]')).toBeNull()
  })

  it.each([false, true])('the Dialog’s foot, «Cancel» first but in TV (%s)', async tv => {
    mode.tv = tv
    const foot = async () => {
      buttons(document, 'Add a code')[0]!.click()
      await settle()
      return [...dialog()!.querySelectorAll('[data-slot="ed-dialog__foot"] button')].map(b =>
        b.textContent?.trim(),
      )
    }
    await show()
    expect(await foot()).toEqual([tv ? 'Add' : 'Cancel', tv ? 'Cancel' : 'Add'])
  })
})

describe('CheatsPanel, the code’s «Formato»', () => {
  async function add() {
    await show()
    buttons(document, 'Add a code')[0]!.click()
    await settle()
    return dialog()!
  }
  const format = (d: HTMLElement) => d.querySelector<HTMLElement>('[data-slot="ed-select"]')!

  it.each([
    [gba, ['Automatic', 'GameShark', 'Action Replay', 'CodeBreaker']],
    [
      ['auto', 'gameShark', 'gameGenie'],
      ['Automatic', 'GameShark', 'Game Genie'],
    ],
    [['actionReplay'], ['Action Replay']],
  ])('offers the console’s formats, the first chosen (%s)', async (formats, names) => {
    bridge.get.mockResolvedValue({ supported: true, formats, cheats: [] })
    const select = format(await add())
    expect(select.textContent?.trim()).toBe(names[0])
    select.focus()
    dispatchNav('confirm')
    await settle()
    expect(
      [...document.querySelectorAll('[data-slot="ed-option"]')].map(o => o.textContent?.trim()),
    ).toEqual(names)
  })

  it('a malformed line is said and nothing is saved until it is fixed', async () => {
    bridge.get.mockResolvedValue({ supported: true, formats: ['actionReplay'], cheats: [] })
    bridge.check.mockResolvedValue([{ line: 3, reason: 'length' }])
    const d = await add()
    type(d.querySelector('textarea')!, '1111')
    await settle()
    buttons(d, 'Add')[0]!.click()
    await settle()
    expect(bridge.set).not.toHaveBeenCalled()
    expect(bridge.check).toHaveBeenLastCalledWith('gba:abc', 'actionReplay', '1111')
    expect(d.textContent).toContain(
      'Line 3 isn’t an Action Replay code: check how many characters it has.',
    )
    expect(d.querySelector('textarea')!.getAttribute('aria-invalid')).toBe('true')

    bridge.check.mockResolvedValue([])
    type(d.querySelector('textarea')!, '02000000 00000063')
    await settle()
    expect(d.textContent).not.toContain('Line 3')
    buttons(d, 'Add')[0]!.click()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [
      { name: '', code: '02000000 00000063', enabled: true, format: 'actionReplay' },
    ])
  })

  it('the list names a code’s format', async () => {
    bridge.get.mockResolvedValue({
      supported: true,
      formats: gba,
      cheats: [{ ...one, format: 'gameShark' }],
    })
    await show()
    expect(rows()[0]!.textContent).toContain('GameShark · 1 line')
  })
})

describe('CheatsPanel, the quick menu’s page', () => {
  it('switches only: no «…», no add, the line saying where codes are added', async () => {
    const root = await show(false)
    expect(rows()).toHaveLength(2)
    expect(root.querySelector('[aria-haspopup="menu"]')).toBeNull()
    expect(buttons(root, 'Add a code')).toHaveLength(0)
    expect(root.textContent).toContain('Add or edit codes from the game’s details.')
    rows()[1]!.querySelector<HTMLElement>('[role="switch"]')!.click()
    await settle()
    expect(bridge.set).toHaveBeenLastCalledWith('gba:abc', [one, { ...two, enabled: true }])
  })
})
