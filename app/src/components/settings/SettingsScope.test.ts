import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SettingsScope from './SettingsScope.vue'
import type { EditLevel } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'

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
      gameFocus: null,
      levelNotes,
      filter: true,
      onlyChanged: false,
    },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
  const text = w.find('[data-slot="ed-scope__note"]')
  return text.exists() ? text.text() : null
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
