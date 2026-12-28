// The import's card: «Importa» waits for the chosen game's saves, without which it could not say
// that it replaces one.
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { GameSaves, ImportCandidate, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { useNavHarness } from '@/design-system/components/navHarness'
import SavesImport from './SavesImport.vue'

vi.mock('@/emu', () => ({ emu: {} }))

useNavHarness()

const card = (targetSaves: GameSaves | null, targetFailed = false) => {
  i18n.global.locale.value = 'en'
  return mount(SavesImport, {
    props: {
      candidate: { handle: 'h', fileName: 'a.sav', format: 'raw', size: 1 } as ImportCandidate,
      target: { id: 'gba:01', title: 'A', console: 'gba' } as LibraryGame,
      targetFound: false,
      targetSaves,
      targetFailed,
      importing: false,
      form: 'side' as const,
    },
    global: { plugins: [i18n] },
  })
}
const go = (w: ReturnType<typeof card>) =>
  w.findAll('button').find(b => b.text().startsWith('Import'))!

describe('SavesImport', () => {
  it('keeps «Import» unavailable, with the reason, while the game’s saves are not read', async () => {
    const w = card(null)
    expect(go(w).attributes('aria-disabled')).toBe('true')
    expect(w.text()).toContain('EmuDome is reading the game’s saves.')
    await go(w).trigger('click')
    expect(w.emitted('import')).toBeUndefined()
    await w.setProps({ targetFailed: true })
    expect(w.text()).toContain('The game’s saves can’t be read. Choose the game again.')
    await w.setProps({ targetSaves: { quick: [], inGame: null } as unknown as GameSaves })
    await go(w).trigger('click')
    expect(w.emitted('import')).toHaveLength(1)
    w.unmount()
  })
})
