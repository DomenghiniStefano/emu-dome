import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import ScopeBar from './ScopeBar.vue'
import { ScopeKind, ScopePick, lastWord, pressScope, stepScope, SCOPE_KINDS } from './scopeBar'

useNavHarness()

const CONSOLES = [
  { value: 'gba', label: 'Game Boy Advance', short: 'GBA' },
  { value: 'nds', label: 'Nintendo DS', short: 'DS' },
]

async function bar(props: Record<string, unknown> = {}, start: ScopeKind = ScopeKind.All) {
  const level = ref<ScopeKind>(start)
  const console = ref('gba')
  const game = ref<string | undefined>(props.game as string | undefined)
  const expose = ref<{ step: (d: -1 | 1) => boolean } | null>(null)
  const root = await scope(() => [
    h(
      ScopeBar,
      {
        ref: expose,
        consoles: CONSOLES,
        filter: true,
        ...props,
        game: game.value,
        modelValue: level.value,
        'onUpdate:modelValue': (v: ScopeKind) => (level.value = v),
        console: console.value,
        'onUpdate:console': (v: string) => (console.value = v),
      },
      {
        game: ({ close }: { close: () => void }) =>
          h(
            'button',
            {
              type: 'button',
              'data-test': 'pick',
              onClick: () => {
                game.value = 'Pocket Quest Advance'
                close()
              },
            },
            'Pocket Quest Advance',
          ),
      },
    ),
  ])
  const radio = (k: ScopeKind) =>
    root.querySelector<HTMLInputElement>(`[data-scope="${k}"] input[type="radio"]`)!
  SCOPE_KINDS.forEach((k, i) => radio(k) && place(radio(k), i * 100, 40))
  return { root, level, console, game, expose, radio }
}
const menu = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot="ed-scope__menu"]')

describe('ScopeBar behaviour (pure)', () => {
  const s = (level: ScopeKind, hasGame = false) => ({ level, hasGame })
  it('a press chooses; the chosen console opens; «Un gioco» with no game chooses and opens', () => {
    expect(pressScope(ScopeKind.All, s(ScopeKind.Console))).toEqual({
      level: ScopeKind.All,
      open: ScopePick.None,
    })
    expect(pressScope(ScopeKind.Console, s(ScopeKind.All)).open).toBe(ScopePick.None)
    expect(pressScope(ScopeKind.Console, s(ScopeKind.Console)).open).toBe(ScopePick.Console)
    expect(pressScope(ScopeKind.Game, s(ScopeKind.All)).open).toBe(ScopePick.Game)
    expect(pressScope(ScopeKind.Game, s(ScopeKind.All, true)).open).toBe(ScopePick.None)
    expect(pressScope(ScopeKind.Game, s(ScopeKind.Game, true)).open).toBe(ScopePick.Game)
  })
  it('steps never round, never onto «Un gioco» with no game', () => {
    expect(stepScope(SCOPE_KINDS, s(ScopeKind.All), -1)).toBeNull()
    expect(stepScope(SCOPE_KINDS, s(ScopeKind.All), 1)).toBe(ScopeKind.Console)
    expect(stepScope(SCOPE_KINDS, s(ScopeKind.Console), 1)).toBeNull()
    expect(stepScope(SCOPE_KINDS, s(ScopeKind.Console, true), 1)).toBe(ScopeKind.Game)
    expect(stepScope(SCOPE_KINDS, s(ScopeKind.Game, true), 1)).toBeNull()
  })
  it('the last word apart', () => {
    expect(lastWord('Game Boy Advance')).toEqual(['Game Boy ', 'Advance'])
    expect(lastWord('GBA')).toEqual(['', 'GBA'])
  })
})

describe('ScopeBar (Ridisegno 2 · 03)', () => {
  it('a radiogroup «Apply to»; voices with ⌄ named whole, their visible name hidden; the hint on the chosen console', async () => {
    const { root, radio } = await bar({}, ScopeKind.Console)
    const group = root.querySelector('[role="radiogroup"]')!
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Apply to',
    )
    expect(radio(ScopeKind.All).getAttribute('aria-label')).toBeNull()
    expect(
      document.getElementById(radio(ScopeKind.All).getAttribute('aria-labelledby')!)!.textContent,
    ).toBe('All games')
    expect(radio(ScopeKind.Console).getAttribute('aria-label')).toBe('Console: Game Boy Advance')
    expect(radio(ScopeKind.Game).getAttribute('aria-label')).toBe('One game')
    const hint = (k: ScopeKind) =>
      document.getElementById(radio(k).getAttribute('aria-describedby')!)!.textContent
    expect(hint(ScopeKind.Console)).toBe('Press again to choose another console.')
    expect(hint(ScopeKind.Game)).toBe('Opens the list of the games in the Library.')
    expect(
      root
        .querySelector('[data-scope="console"] [data-slot="ed-scope__name"]')!
        .getAttribute('aria-hidden'),
    ).toBe('true')
    expect(radio(ScopeKind.Console).checked).toBe(true)
  })

  it('the console not chosen: a press chooses it and opens nothing; chosen, a press opens the list, a choice closes it and the focus goes back', async () => {
    const { root, level, console, radio } = await bar()
    radio(ScopeKind.Console).click()
    await nextTick()
    expect(level.value).toBe(ScopeKind.Console)
    expect(menu(root)).toBeNull()
    radio(ScopeKind.Console).click()
    await nextTick()
    const list = menu(root)!
    expect(list.getAttribute('role')).toBe('listbox')
    expect(list.getAttribute('aria-label')).toBe('Console')
    expect(document.activeElement!.textContent).toContain('Game Boy Advance')
    ;[...list.querySelectorAll<HTMLElement>('[role="option"]')][1]!.click()
    await nextTick()
    await nextTick()
    expect(console.value).toBe('nds')
    expect(menu(root)).toBeNull()
    expect(document.activeElement).toBe(radio(ScopeKind.Console))
  })

  it('«One game» with no game chooses it and opens the picker; closed with no choice the level goes back', async () => {
    const { root, level, radio } = await bar({}, ScopeKind.Console)
    radio(ScopeKind.Game).click()
    await nextTick()
    expect(level.value).toBe(ScopeKind.Game)
    expect(menu(root)!.getAttribute('aria-label')).toBe('Choose a game')
    dispatchNav('back')
    await nextTick()
    expect(menu(root)).toBeNull()
    expect(level.value).toBe(ScopeKind.Console)
  })

  it('a game chosen in the picker: the level stays, its name named on the voice, the console without ⌄', async () => {
    const { root, level, radio } = await bar()
    radio(ScopeKind.Game).click()
    await nextTick()
    root.querySelector<HTMLElement>('[data-test="pick"]')!.click()
    await nextTick()
    await nextTick()
    expect(level.value).toBe(ScopeKind.Game)
    expect(menu(root)).toBeNull()
    expect(radio(ScopeKind.Game).getAttribute('aria-label')).toBe('Game: Pocket Quest Advance')
    expect(root.querySelector('[data-scope="console"]')!.hasAttribute('data-pick')).toBe(false)
    expect(root.querySelector('[data-scope="console"] [data-slot="ed-scope__last"] svg')).toBeNull()
  })

  it('the keyboard’s arrows move and choose, never open, never choose «One game» with no game', async () => {
    const { root, level, radio } = await bar()
    radio(ScopeKind.All).focus()
    radio(ScopeKind.All).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    )
    await nextTick()
    expect(level.value).toBe(ScopeKind.Console)
    expect(document.activeElement).toBe(radio(ScopeKind.Console))
    radio(ScopeKind.Console).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    )
    await nextTick()
    expect(document.activeElement).toBe(radio(ScopeKind.Game))
    expect(level.value).toBe(ScopeKind.Console)
    expect(menu(root)).toBeNull()
  })

  it('step() (L2 / R2) changes level without opening, never round', async () => {
    const { root, level, expose } = await bar({ game: 'Star Pilot' })
    expect(expose.value!.step(-1)).toBe(false)
    expect(expose.value!.step(1)).toBe(true)
    await nextTick()
    expect(expose.value!.step(1)).toBe(true)
    await nextTick()
    expect(level.value).toBe(ScopeKind.Game)
    expect(expose.value!.step(1)).toBe(false)
    expect(menu(root)).toBeNull()
  })

  it('no voices: the row says the settings apply to the whole app, with the filter', async () => {
    const { root } = await bar({ kinds: [] })
    expect(root.querySelector('[role="radiogroup"]')).toBeNull()
    expect(root.querySelector('[data-slot="ed-scope__note"]')!.textContent).toBe(
      'They apply to the whole app.',
    )
    expect(root.querySelector('[data-slot="ed-scope__filter"]')!.textContent).toBe(
      'Show only the changed ones',
    )
  })
})
