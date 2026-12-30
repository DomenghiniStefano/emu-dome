import { describe, expect, it, vi } from 'vitest'
import type { ScreenStatus, SettingRow } from '@/emu'
import { backKeyLabel } from './hints'
import { cycleStartingAt, layoutCard, sourceLine, stepper } from './screenCards'
import { ScreenPickId, pickChanges, screenPicks, setByHand } from './screenPicks'
import { isEmptySlot, mainSlotCount, slotName } from './slots'
import { chosenSpeed, followedSpeed, modeSpeeds, speedChoices } from './speedChoices'
import { ToolId, menuTools } from './tools'

// The bridge reads Tauri's internals when it loads; these pure functions need only its constant.
vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {},
}))

const x = (value: number) => ({ kind: 'factor', value }) as const
const MAX = { kind: 'max' } as const

const row = (key: string, value: unknown, source: SettingRow['source']): SettingRow =>
  ({ key, value, source, changed: source !== 'default' }) as SettingRow

describe('hints', () => {
  it('shows only the key of the input in use', () => {
    expect(backKeyLabel('keyboard')).toBe('flow.hintEsc')
    expect(backKeyLabel('controller')).toBe('controls.button.b')
    expect(backKeyLabel('touch')).toBeNull()
  })
})

describe('quick saves', () => {
  it('shows Automatico and four slots on desktop, two on the phone', () => {
    expect(mainSlotCount(false)).toBe(5)
    expect(mainSlotCount(true)).toBe(3)
  })
  it('names the auto slot and the numbered ones', () => {
    expect(slotName(0)).toEqual({ key: 'qm.auto' })
    expect(slotName(3)).toEqual({ key: 'qm.slot', params: { slot: 3 } })
  })
  it('tells an empty slot from a saved one', () => {
    const empty = { slot: 1, savedAt: null, thumbUrl: null }
    const saved = { slot: 1, savedAt: Date.UTC(2026, 10, 18, 9, 30), thumbUrl: null }
    expect(isEmptySlot(undefined)).toBe(true)
    expect(isEmptySlot(empty)).toBe(true)
    expect(isEmptySlot(saved)).toBe(false)
  })
})

describe('speeds', () => {
  it('reads the two modes from their settings, with the defaults', () => {
    expect(modeSpeeds('2', 'max')).toEqual({ ff: x(2), slow: MAX })
    expect(modeSpeeds(null, '')).toEqual({ ff: x(4), slow: x(0.5) })
  })
  it('finds the choice the game runs at, none for a speed set elsewhere', () => {
    const choices = speedChoices(x(4), x(0.5))
    expect(choices.map(c => c.id)).toEqual(['normal', 'ff', 'slow'])
    expect(chosenSpeed(choices, x(1))).toBe('normal')
    expect(chosenSpeed(choices, x(0.5))).toBe('slow')
    expect(chosenSpeed(choices, x(3))).toBe('')
  })
  it('moves the game to a mode its new setting changed, only when that mode is in use', () => {
    const before = { ff: x(4), slow: x(0.5) }
    expect(followedSpeed(x(4), { ff: x(2), slow: x(0.5) }, before)).toEqual(x(2))
    expect(followedSpeed(x(0.5), { ff: x(4), slow: x(0.25) }, before)).toEqual(x(0.25))
    expect(followedSpeed(x(1), { ff: x(2), slow: x(0.25) }, before)).toBeNull()
    expect(followedSpeed(x(4), before, before)).toBeNull()
  })
})

describe('tools', () => {
  const base = {
    phone: false,
    dualScreen: false,
    muted: false,
    fullscreen: true,
    screens: null,
  }
  const screens = (over: Partial<ScreenStatus>): ScreenStatus => ({
    dualScreen: true,
    layout: 'vertical',
    cycle: ['vertical', 'side'],
    swapped: false,
    swapHold: false,
    hasCustom: false,
    lidSupported: true,
    lidClosed: false,
    phonePlacement: false,
    ...over,
  })
  it('gives every game Riavvia, Cattura, full screen on the computer and Muto', () => {
    expect(menuTools(base).map(t => t.id)).toEqual([
      ToolId.Restart,
      ToolId.Screenshot,
      ToolId.Fullscreen,
      ToolId.Mute,
    ])
    expect(menuTools(base).find(t => t.id === ToolId.Fullscreen)?.pressed).toBe(true)
  })
  it('has no full screen on the phone nor in TV, and no key table anywhere', () => {
    for (const where of [{ phone: true }, { tv: true }]) {
      const ids = menuTools({ ...base, ...where }).map(t => t.id)
      expect(ids).not.toContain(ToolId.Fullscreen)
    }
  })
  it('puts «Riavvolgi» last while the rewind holds something', () => {
    expect(menuTools({ ...base, rewind: true }).at(-1)?.id).toBe(ToolId.Rewind)
    expect(menuTools(base).map(t => t.id)).not.toContain(ToolId.Rewind)
  })
  it('puts swap and the lid first for NDS and 3DS; the lid is named for what a tap does', () => {
    const tools = menuTools({ ...base, dualScreen: true })
    expect(tools.slice(0, 2).map(t => t.id)).toEqual([ToolId.SwapScreens, ToolId.CloseLid])
    const on = menuTools({
      ...base,
      dualScreen: true,
      screens: screens({ swapped: true, lidClosed: true }),
    })
    expect(on.find(t => t.id === ToolId.SwapScreens)?.pressed).toBe(true)
    // Trello #163: closed, the tap opens it, and the tile says so (no «pressed» state for the lid).
    expect(on.find(t => t.id === ToolId.CloseLid)?.label).toBe('qm.openLid')
    expect(on.find(t => t.id === ToolId.CloseLid)?.pressed).toBeUndefined()
    expect(tools.find(t => t.id === ToolId.CloseLid)?.label).toBe('qm.closeLid')
  })
  it('disables the lid with the reason where the emulator has none (3DS)', () => {
    const lid = menuTools({
      ...base,
      dualScreen: true,
      screens: screens({ lidSupported: false }),
    }).find(t => t.id === ToolId.CloseLid)
    expect(lid?.available).toBe(false)
    expect(lid?.why).toBe('qm.lidUnsupported')
  })
  it('names Muto as its tile says it: «Audio spento» while on', () => {
    const muted = menuTools({ ...base, muted: true }).find(t => t.id === ToolId.Mute)
    expect(muted?.label).toBe('qm.tool.muted')
    expect(muted?.pressed).toBe(true)
    expect(menuTools(base).find(t => t.id === ToolId.Mute)?.label).toBe('qm.mute')
  })
})

describe('G09 cards', () => {
  it('shows the layout card disabled with its reason while the touch layout places the screens', () => {
    const status = {
      dualScreen: true,
      layout: 'side',
      cycle: ['vertical', 'side'],
      swapped: false,
      swapHold: false,
      hasCustom: false,
      lidSupported: true,
      lidClosed: false,
      phonePlacement: true,
    } satisfies ScreenStatus
    const card = layoutCard({ status, row: undefined, consoleName: 'DS', set: vi.fn() })
    expect(card.value).toEqual({ key: 'qm.layoutPhone.value' })
    expect(card.sub).toEqual({ key: 'qm.layoutPhone.where' })
    expect(card.locked).toBe(true)
    expect(card.prev).toBe(null)
    expect(card.next).toBe(null)
  })

  it('steps the layout card through the cycle, from the layout shown', () => {
    const set = vi.fn()
    const status = {
      dualScreen: true,
      layout: 'side',
      cycle: ['vertical', 'side', 'big_small'],
      swapped: false,
      swapHold: false,
      hasCustom: false,
      lidSupported: true,
      lidClosed: false,
      phonePlacement: false,
    } satisfies ScreenStatus
    const card = layoutCard({ status, row: undefined, consoleName: 'Nintendo DS', set })
    expect(card.name).toEqual({ key: 'qm.layout' })
    expect(card.value).toEqual({ key: 'settings.screens.cycle.option.side' })
    card.next?.()
    card.prev?.()
    expect(set.mock.calls).toEqual([['big_small'], ['vertical']])
    // The game's own cycle: its line says so.
    const own = layoutCard({
      status,
      row: row('screens.cycle', ['side', 'big_small', 'vertical'], 'game'),
      consoleName: 'Nintendo DS',
      set,
    })
    expect(own.sub).toEqual({ key: 'qm.source.game' })
    // A layout shown from outside the cycle (the editor's custom) steps into it.
    const outside = layoutCard({
      status: { ...status, layout: 'custom' },
      row: undefined,
      consoleName: 'Nintendo DS',
      set,
    })
    expect(outside.prev).toBeNull()
    outside.next?.()
    expect(set).toHaveBeenLastCalledWith('vertical')
  })
  it('turns the cycle to start at the chosen layout, keeping its order', () => {
    expect(cycleStartingAt(['vertical', 'side', 'big_small', 'top_only'], 'big_small')).toEqual([
      'big_small',
      'top_only',
      'vertical',
      'side',
    ])
    expect(cycleStartingAt(['vertical', 'side'], 'custom')).toEqual(['custom', 'vertical', 'side'])
  })
  it('steps through the options and stops at the ends', () => {
    const set = vi.fn()
    const middle = stepper(['a', 'b', 'c'], 'b', set)
    middle.prev?.()
    middle.next?.()
    expect(set.mock.calls).toEqual([['a'], ['c']])
    expect(stepper(['a', 'b'], 'a', set).prev).toBeNull()
    expect(stepper(['a', 'b'], 'b', set).next).toBeNull()
    expect(stepper([], 'z', set)).toEqual({ prev: null, next: null })
  })
  it('says where a value comes from', () => {
    expect(sourceLine(row('k', 1, 'session'), 'GBA')).toEqual({ key: 'qm.source.game' })
    expect(sourceLine(row('k', 1, 'game'), 'GBA')).toEqual({ key: 'qm.source.game' })
    expect(sourceLine(row('k', 1, 'console'), 'GBA')).toEqual({
      key: 'settingsUi.sameAs',
      level: { key: 'settingsUi.scope.console', params: { console: 'GBA' } },
    })
    expect(sourceLine(undefined, 'GBA')).toEqual({
      key: 'settingsUi.sameAs',
      level: { key: 'settingsUi.scope.global' },
    })
  })
})

describe('screen picks', () => {
  const values: Record<string, string> = {
    'video.scale': 'integer',
    'video.filter': 'none',
    'fx.fxpick': 'none',
  }
  const value = (key: string) => values[key] ?? null

  it('marks the pick whose every value is the current one', () => {
    const picks = screenPicks({ value, locked: () => null })
    expect(picks.map(p => [p.id, p.on])).toEqual([
      [ScreenPickId.Sharp, true],
      [ScreenPickId.Soft, false],
      [ScreenPickId.Lcd, false],
      [ScreenPickId.Crt, false],
    ])
    expect(picks.every(p => p.available)).toBe(true)
    expect(picks[0]?.label).toBe('qm.picks.sharp')
  })

  it('disables a pick that would change a locked setting (the effects on Compatible)', () => {
    const picks = screenPicks({
      value,
      locked: key => (key === 'fx.fxpick' ? 'settingsUi.lockedNeedsNative' : null),
    })
    // The picks with no effect stay: smoothing works on both methods (a11-204).
    expect(picks.filter(p => p.available).map(p => p.id)).toEqual([
      ScreenPickId.Sharp,
      ScreenPickId.Soft,
    ])
    expect(picks[2]?.why).toBe('settingsUi.needsNativeCard')
    expect(picks[0]?.why).toBeNull()
  })

  it('keeps «Pixel netti» usable on Compatible with an effect stored', () => {
    const picks = screenPicks({
      value: key => (key === 'fx.fxpick' ? 'lcd' : value(key)),
      locked: key => (key === 'fx.fxpick' ? 'settingsUi.lockedNeedsNative' : null),
    })
    expect(picks[0]?.available).toBe(true)
  })

  it('says «by hand» only when no card is on and a value was set', () => {
    const none = screenPicks({ value: () => null, locked: () => null })
    expect(setByHand(none, () => 'default')).toBe(false)
    expect(setByHand(none, k => (k === 'video.filter' ? 'global' : 'default'))).toBe(true)
    const on = screenPicks({ value, locked: () => null })
    expect(setByHand(on, () => 'global')).toBe(false)
  })

  it('changes only the values that differ', () => {
    expect(pickChanges(ScreenPickId.Lcd, value)).toEqual([['fx.fxpick', 'lcd']])
    expect(pickChanges(ScreenPickId.Sharp, value)).toEqual([])
    expect(pickChanges(ScreenPickId.Crt, value)).toEqual([['fx.fxpick', 'crt']])
  })

  it('never touches the image size: every pick works with the size held', () => {
    const at = (key: string) => (key === 'video.scale' ? 'fill' : value(key))
    const picks = screenPicks({
      value: at,
      locked: key => (key === 'video.scale' ? 'qm.layoutPhone.why' : null),
    })
    expect(picks.every(p => p.available)).toBe(true)
    expect(picks[0]?.on).toBe(true)
    for (const id of Object.values(ScreenPickId))
      expect(pickChanges(id, at).map(([key]) => key)).not.toContain('video.scale')
  })
})
