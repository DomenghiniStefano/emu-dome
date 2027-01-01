import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SettingsScope from './SettingsScope.vue'
import type { EditLevel } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'
import { settle } from '@/design-system/components/navHarness'

vi.mock('@/emu', () => ({ emu: {} }))

/** A page with the three levels, at `at`. */
function scopeBar(at: EditLevel) {
  const level = ref<EditLevel>(at)
  return {
    level,
    contextConsole: computed(() => 'gba' as const),
    consoleOptions: computed(() => [{ id: 'gba' as const, text: 'GBA' }]),
    findContextConsole: async () => {},
    pickConsole: () => {},
    scoped: computed(() => true),
    levels: computed<EditLevel[]>(() => ['global', 'console', 'game']),
    game: ref({ scope: { level: 'game', console: 'gba', game: 'gba:1' }, title: 'Kirby' }),
    pickable: computed(() => []),
    pickGame: () => {},
    shown: computed(() => level.value),
    effective: computed(() => level.value),
    scope: computed(() => ({ level: 'global' as const })),
    levelName: (l: string) => l,
    goTo: () => {},
  } as unknown as ReturnType<typeof useSettingsScope>
}

const note = (at: EditLevel, levelNotes: boolean) => {
  i18n.global.locale.value = 'en'
  const w = mount(SettingsScope, {
    props: {
      scopeBar: scopeBar(at),
      levelNotes,
      filter: true,
      onlyChanged: false,
    },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
  const text = w.find('[data-slot="ed-scope__note"]')
  // The bar keeps its (empty) status line where there is nothing to say.
  return text.exists() && text.text() ? text.text() : null
}

describe('SettingsScope', () => {
  it('the phone says what every level changes; desk and TV only what «All games» does', () => {
    const t = i18n.global.t
    expect(note('global', false)).toBe(t('settingsUi.scope.globalLine'))
    expect(note('console', false)).toBeNull()
    expect(note('game', false)).toBeNull()
    expect(note('global', true)).toBe(t('settingsUi.scope.globalLine'))
    expect(note('console', true)).toContain(t('console.gba'))
    expect(note('game', true)).not.toBeNull()
  })
})

describe('SettingsScope, «Un gioco» and the pages with one level', () => {
  it('the picker lists the page’s games and a pick goes to the scope', async () => {
    const bar = scopeBar('global')
    const picked: string[] = []
    const games = [
      { id: 'gba:1', title: 'Kirby', console: 'gba' },
      { id: 'nds:2', title: 'Mario Kart', console: 'nds' },
    ]
    Object.assign(bar, {
      game: ref(null),
      pickable: computed(() => games),
      pickGame: (g: { id: string }) => picked.push(g.id),
    })
    i18n.global.locale.value = 'en'
    const w = mount(SettingsScope, {
      props: { scopeBar: bar, levelNotes: false, filter: false, onlyChanged: false },
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
      attachTo: document.body,
    })
    await settle()
    await w.find('[data-scope="game"] input').trigger('click')
    const items = () => [
      ...document.querySelectorAll<HTMLElement>('[data-slot="ed-scope__menu"] button'),
    ]
    expect(items().map(b => b.textContent)).toEqual([
      expect.stringContaining('Kirby'),
      expect.stringContaining('Mario Kart'),
    ])
    items()[1]!.click()
    expect(picked).toEqual(['nds:2'])
    w.unmount()
  })

  it('a page with one level: its note in the bar’s place', () => {
    const bar = scopeBar('global')
    Object.assign(bar, { scoped: computed(() => false) })
    i18n.global.locale.value = 'en'
    const w = mount(SettingsScope, {
      props: {
        scopeBar: bar,
        levelNotes: false,
        filter: false,
        onlyChanged: false,
        pageNote: 'Only on this computer',
      },
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    })
    expect(w.find('[data-slot="ed-scope__note"]').text()).toBe('Only on this computer')
    expect(w.find('[data-slot="ed-scope__opts"]').exists()).toBe(false)
  })
})

describe('SettingsScope, «Ripristina tutte»', () => {
  const show = (resettable: boolean, at: EditLevel = 'console') => {
    i18n.global.locale.value = 'en'
    return mount(SettingsScope, {
      props: {
        scopeBar: scopeBar(at),
        levelNotes: false,
        filter: true,
        onlyChanged: false,
        resettable,
      },
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
      attachTo: document.body,
    })
  }
  const t = i18n.global.t

  it('is offered only while the level has a value of its own', () => {
    const none = show(false)
    expect(none.find('[data-slot="ed-scope__actions"]').exists()).toBe(false)
    none.unmount()
    const some = show(true)
    expect(some.get('[data-slot="ed-scope__actions"]').text()).toBe(t('settingsUi.resetAll.button'))
    some.unmount()
  })

  it('asks first, naming the level; resets only once confirmed', async () => {
    const w = show(true, 'console')
    await w.get('[data-slot="ed-scope__actions"] button').trigger('click')
    await settle()
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]')!
    expect(dialog.textContent).toContain(
      t('settingsUi.resetAll.console', { console: t('console.gba') }),
    )
    expect(w.emitted('resetAll')).toBeUndefined()
    const confirm = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === t('settingsUi.resetAll.button'),
    )!
    confirm.click()
    await settle()
    expect(w.emitted('resetAll')).toHaveLength(1)
    w.unmount()
  })
})
