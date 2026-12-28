import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
// Ridisegno 2 · 03: the superseded bar (levels with a Select), kept for its callers until they move
// to the package's ScopeBar.
import ScopeBar from './ScopeBarLevels.vue'
import type { ScopeLevel } from './scopeBar'

useNavHarness()

const LEVELS: ScopeLevel[] = [
  { value: 'global', name: 'All games', short: 'All', hint: 'The starting value' },
  {
    value: 'console',
    name: 'Console',
    hint: 'Only DS games',
    consoles: [
      { value: 'gba', label: 'Game Boy Advance', short: 'GBA' },
      { value: 'nds', label: 'Nintendo DS', short: 'DS' },
    ],
  },
  { value: 'game', name: 'This game', short: 'Game', hint: 'Pocket Quest' },
]

async function bar(props: Record<string, unknown> = {}) {
  const level = ref('global')
  const console = ref('nds')
  const changed = ref(false)
  const expose = ref<{ step: (d: -1 | 1) => boolean } | null>(null)
  const root = await scope(() => [
    h(ScopeBar, {
      ref: expose,
      levels: LEVELS,
      note: 'Only DS games change.',
      filter: true,
      modelValue: level.value,
      'onUpdate:modelValue': (v: string) => (level.value = v),
      console: console.value,
      'onUpdate:console': (v: string) => (console.value = v),
      changedOnly: changed.value,
      'onUpdate:changedOnly': (v: boolean) => (changed.value = v),
      ...props,
    }),
  ])
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  radios.forEach((r, i) => place(r, i * 100, 40))
  return { root, level, console, changed, expose, radios }
}

describe('ScopeBar', () => {
  it('a radiogroup named by its label; each level named by its name and line; the chosen one ticked', async () => {
    const { root, radios } = await bar()
    const group = root.querySelector('[role="radiogroup"]')!
    expect(
      document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent!.trim(),
    ).toBe('You are changing the settings of')
    const names = radios.map(r =>
      r
        .getAttribute('aria-labelledby')!
        .split(' ')
        .map(i => document.getElementById(i)!.textContent!.trim()),
    )
    expect(names[0]).toEqual(['All gamesAll', 'The starting value'])
    expect(names[2]![1]).toBe('Pocket Quest')
    expect(radios.map(r => r.checked)).toEqual([true, false, false])
    expect(root.querySelector('[role="status"]')!.textContent).toBe('Only DS games change.')
  })

  it('the d-pad moves between the levels without choosing; A chooses', async () => {
    const { level, radios } = await bar()
    radios[0]!.focus()
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement).toBe(radios[1])
    expect(level.value).toBe('global')
    dispatchNav('right')
    dispatchNav('confirm')
    await nextTick()
    expect(level.value).toBe('game')
  })

  it('the console Select is named «Console: …» and holds its whole and short names', async () => {
    const { root, level } = await bar()
    const select = root.querySelector<HTMLElement>('[data-slot="ed-select"]')!
    expect(select.getAttribute('aria-label')).toBe('Console: Nintendo DS')
    expect(select.textContent).toContain('Nintendo DS')
    expect(select.textContent).toContain('DS')
    expect(level.value).toBe('global')
  })

  it('step() goes to the level before or after, never round (L2 / R2)', async () => {
    const { level, expose } = await bar()
    expect(expose.value!.step(-1)).toBe(false)
    expect(expose.value!.step(1)).toBe(true)
    await nextTick()
    expect(level.value).toBe('console')
    expect(expose.value!.step(1)).toBe(true)
    await nextTick()
    expect(level.value).toBe('game')
    expect(expose.value!.step(1)).toBe(false)
  })

  it('«Changed only» is a switch named by its words', async () => {
    const { root, changed } = await bar()
    const input = root.querySelector<HTMLInputElement>('input[role="switch"]')!
    expect(document.getElementById(input.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Changed only',
    )
    input.click()
    await nextTick()
    expect(changed.value).toBe(true)
  })

  it('no levels: the row that takes its place says the settings apply to the whole app', async () => {
    const { root } = await bar({ levels: [], filter: false, note: undefined })
    expect(root.querySelector('[role="radiogroup"]')).toBeNull()
    expect(root.textContent).toBe('They apply to the whole app.')
  })

  it('no levels, with a note: the note in that row (a page of games, a11-038)', async () => {
    const { root } = await bar({ levels: [], filter: false, note: 'For all games.' })
    expect(root.textContent).toBe('For all games.')
  })
})
