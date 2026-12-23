import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, type PropType } from 'vue'
import { mount } from '@vue/test-utils'
import type { GameSaves, LibraryGame, QuickSave } from '@/emu'
import { i18n } from '@/i18n'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import SavesGamePanel from './SavesGamePanel.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
  isAutoSlot: () => false,
}))

useNavHarness()

// SaveSlot stands in as its tile: `data-save-slot`, and a play button only while it holds a save.
const SlotStub = defineComponent({
  props: { quick: { type: Object as PropType<QuickSave>, required: true } },
  emits: ['deleted', 'play'],
  setup: props => () =>
    h('div', { 'data-save-slot': props.quick.slot }, [
      props.quick.savedAt !== null ? h('button', `play ${props.quick.slot}`) : null,
    ]),
})

const game = (id: string) => ({ id, title: id, colour: '#123456' }) as LibraryGame
const slot = (n: number, saved = true): QuickSave => ({
  slot: n,
  size: 10,
  savedAt: saved ? 1 : null,
  thumbUrl: null,
  outdated: false,
})
const saves = (quick: QuickSave[]): GameSaves => ({ inGame: null, quick, backups: [], broken: [] })

function panel(g: LibraryGame, s: GameSaves) {
  return track(
    mount(SavesGamePanel, {
      props: { game: g, saves: s, detail: '', form: 'side', device: 'desk' },
      global: { plugins: [i18n], stubs: { SaveSlot: SlotStub } },
      attachTo: document.body,
    }),
  )
}

async function deleteSlot(w: ReturnType<typeof panel>, n: number) {
  const tile = w.findAllComponents(SlotStub).find(c => c.props('quick').slot === n)!
  tile.vm.$emit('deleted', n)
  await nextTick()
  expect(w.emitted('changed')).toHaveLength(1)
}
const settle = async () => {
  for (let i = 0; i < 3; i++) await nextTick()
}
const focused = () => document.activeElement?.textContent

describe('SavesGamePanel: the focus after a delete', () => {
  it('goes to the next slot that still has a save once the saves are loaded again', async () => {
    const w = panel(game('gba:a'), saves([slot(1), slot(2), slot(3)]))
    await deleteSlot(w, 2)
    await w.setProps({ saves: saves([slot(1), slot(2, false), slot(3)]) })
    await settle()
    expect(focused()).toBe('play 3')
  })

  it('goes to the slot before when the deleted one was the last with a save', async () => {
    const w = panel(game('gba:a'), saves([slot(1), slot(2), slot(3)]))
    await deleteSlot(w, 3)
    await w.setProps({ saves: saves([slot(1), slot(2), slot(3, false)]) })
    await settle()
    expect(focused()).toBe('play 2')
  })

  it('does not move the focus when another game is shown by the time saves arrive', async () => {
    const w = panel(game('gba:a'), saves([slot(1), slot(2), slot(3)]))
    const before = document.createElement('button')
    document.body.append(before)
    await deleteSlot(w, 2)
    // The reload failed: no new saves for this game; another game is picked in the list.
    before.focus()
    await w.setProps({ game: game('gba:b'), saves: saves([slot(1), slot(2)]) })
    await settle()
    expect(document.activeElement).toBe(before)
  })
})
