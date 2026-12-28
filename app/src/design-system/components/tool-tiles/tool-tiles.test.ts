import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { Camera, Volume2, X } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import ToolTile from './ToolTile.vue'
import ToolTiles from './ToolTiles.vue'
import { ToolTilesColumns } from './variants'

useNavHarness()

async function tools(onClick: (name: string) => void) {
  const root = await scope(() => [
    h(
      ToolTiles,
      {
        columns: ToolTilesColumns.Three,
        'aria-label': 'Strumenti',
        note: 'L’emulatore di questo gioco non può chiudere il coperchio.',
      },
      () => [
        h(ToolTile, { icon: Camera, label: 'Cattura', onClick: () => onClick('shot') }),
        h(ToolTile, {
          icon: X,
          label: 'Coperchio',
          pressed: false,
          disabled: true,
          onClick: () => onClick('lid'),
        }),
        h(ToolTile, {
          icon: Volume2,
          label: 'Muto',
          pressed: true,
          onClick: () => onClick('mute'),
        }),
      ],
    ),
  ])
  const tiles = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-tool"]')]
  tiles.forEach((t, i) => place(t, i * 100, 0))
  return { root, tiles }
}

describe('ToolTiles', () => {
  it('is a group; a switch says whether it is on, an action says nothing', async () => {
    const { root, tiles } = await tools(() => {})
    expect(root.querySelector('[data-slot="ed-tools"]')?.getAttribute('role')).toBe('group')
    expect(tiles[0]?.hasAttribute('aria-pressed')).toBe(false)
    expect(tiles[2]?.getAttribute('aria-pressed')).toBe('true')
  })

  it('only the row of the quick menu marks itself, for its own look', async () => {
    const { root } = await tools(() => {})
    expect(root.querySelector('[data-slot="ed-tools"]')?.hasAttribute('data-row')).toBe(false)
    const row = await scope(() => [
      h(ToolTiles, { columns: ToolTilesColumns.Row, 'aria-label': 'Strumenti' }, () => [
        h(ToolTile, { icon: Camera, label: 'Cattura' }),
      ]),
    ])
    expect(row.querySelector('[data-slot="ed-tools"]')?.hasAttribute('data-row')).toBe(true)
  })

  it('the controller skips an unavailable tool and confirms the next', async () => {
    const onClick = vi.fn()
    const { tiles } = await tools(onClick)
    tiles[0]?.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(tiles[2])
    dispatchNav('confirm')
    expect(onClick).toHaveBeenCalledWith('mute')
  })

  it('an unavailable tool is described by the note and a press does nothing', async () => {
    const onClick = vi.fn()
    const { root, tiles } = await tools(onClick)
    const note = root.querySelector('[data-slot="ed-qm__note"]')
    expect(note?.id).toBeTruthy()
    expect(tiles[1]?.getAttribute('aria-describedby')).toBe(note?.id)
    expect(tiles[0]?.hasAttribute('aria-describedby')).toBe(false)
    tiles[1]?.click()
    expect(onClick).not.toHaveBeenCalled()
  })
})
