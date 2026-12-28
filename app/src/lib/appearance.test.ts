import { afterEach, describe, expect, it, vi } from 'vitest'

// The settings never arrive: what is on <html> is what startAppearance set before them.
vi.mock('@/emu', () => ({ emu: { settings: { page: () => new Promise(() => {}) } } }))
vi.mock('@/composables/useSettingsChanged', () => ({ onSettingsChanged: () => Promise.resolve() }))

function systemReduces(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('reduced-motion'),
    addEventListener: () => {},
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  delete document.documentElement.dataset.motion
})

describe('startAppearance', () => {
  it("sets the system's reduced motion at once, before the settings load", async () => {
    systemReduces(true)
    const { startAppearance } = await import('./appearance')
    startAppearance()
    expect(document.documentElement.dataset.motion).toBe('reduce')
  })

  it('leaves motion on when the system does not reduce it', async () => {
    systemReduces(false)
    const { startAppearance } = await import('./appearance')
    startAppearance()
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })
})
