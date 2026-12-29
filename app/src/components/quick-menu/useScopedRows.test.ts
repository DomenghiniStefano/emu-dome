// @vitest-environment node
// The pages the quick menu's rows are read from come from the schema, not from the key's prefix:
// «Schermi e immagine» (`screens`) holds `fx.*` and `video.scale`.
import { describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { SettingsSchema } from '@/emu'
import { useScopedRows } from './useScopedRows'

const bridge = vi.hoisted(() => ({ page: vi.fn() }))
vi.mock('@/emu', () => ({
  emu: { settings: { page: bridge.page, onChanged: () => Promise.resolve(() => {}) } },
}))
vi.mock('@/lib/settingsModel', () => ({
  loadSchema: () =>
    Promise.resolve({
      entries: [
        { key: 'video.scale', page: 'screens' },
        { key: 'fx.fxpick', page: 'screens' },
        { key: 'audio.vol', page: 'audio' },
      ],
    } as unknown as SettingsSchema),
}))

describe('useScopedRows', () => {
  it('reads each key on the page the schema puts it on, once per page', async () => {
    bridge.page.mockImplementation((page: string) =>
      Promise.resolve(
        page === 'screens'
          ? [
              { key: 'video.scale', value: 'fit', source: 'global' },
              { key: 'fx.fxpick', value: 'none', source: 'global' },
              { key: 'video.filter', value: 'nearest', source: 'global' },
            ]
          : [{ key: 'audio.vol', value: 80, source: 'global' }],
      ),
    )
    const scope = effectScope()
    const rows = scope.run(() =>
      useScopedRows(vi.fn(), ['video.scale', 'fx.fxpick', 'audio.vol'], () => ({
        level: 'global',
      })),
    )!
    await rows.load()
    expect(bridge.page.mock.calls.map(c => c[0]).sort()).toEqual(['audio', 'screens'])
    expect(Object.keys(rows.rows.value).sort()).toEqual(['audio.vol', 'fx.fxpick', 'video.scale'])
    scope.stop()
  })
})
