import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { i18n } from '@/i18n'
import type { GameSession } from '@/components/game/useGameSession'
import { createToasts } from '@/composables/useToasts'
import type { PadInfo } from '@/emu'
import { useShellEvents } from './useShellEvents'

const pads = vi.hoisted(() => ({
  connected: (() => {}) as (p: unknown) => void,
  gone: (() => {}) as (p: unknown) => void,
}))
vi.mock('@/emu', () => {
  const off = async () => () => {}
  return {
    emu: {
      onMenu: off,
      onNav: off,
      onHotkey: off,
      onEffectError: off,
      onBiosFallback: off,
      onHealth: off,
      onEvent: off,
      onGamepadConnected: async (cb: (p: unknown) => void) => {
        pads.connected = cb
        return () => {}
      },
      onGamepadDisconnected: async (cb: (p: unknown) => void) => {
        pads.gone = cb
        return () => {}
      },
      diagnostics: async () => [],
      saves: { migration: async () => ({ running: false }), onMigration: off },
    },
  }
})
vi.mock('@/composables/useSettingsChanged', () => ({ onSettingsChanged: async () => () => {} }))
vi.mock('@/lib/library', () => ({ startLibrary: async () => () => {} }))
vi.mock('@/lib/keymap', () => ({ loadKeymap: async () => {} }))
vi.mock('@/composables/useUiMode', () => ({ tvAsksFor: () => false }))
vi.mock('@/components/touch/useControllerLoss', () => ({ touchSpeaksFor: () => false }))

const PAD = { id: 1, name: 'Pad', family: 'xbox', vendor: 0, product: 0, battery: null } as PadInfo

describe('useShellEvents', () => {
  it('no controller toast while the first run is up', async () => {
    const toasts = createToasts()
    const firstRun = ref(true)
    let listen = async () => {}
    const w = mount(
      defineComponent({
        setup() {
          const session = { game: ref(null), onHotkey: () => {}, onEmuEvent: () => {} }
          listen = useShellEvents(
            session as unknown as GameSession,
            toasts,
            async () => () => {},
            () => firstRun.value,
          ).listen
          return () => null
        },
      }),
      { global: { plugins: [i18n] } },
    )
    await listen()
    pads.connected(PAD)
    pads.gone(PAD)
    expect(toasts.list.value).toHaveLength(0)
    firstRun.value = false
    pads.connected(PAD)
    pads.gone(PAD)
    expect(toasts.list.value).toHaveLength(2)
    w.unmount()
  })
})
