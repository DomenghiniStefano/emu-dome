import { describe, expect, it } from 'vitest'
import { canRedo, canUndo, commit, historyOf, redo, undo } from './editorHistory'
import {
  fitToolbar,
  lockedForScreen,
  MENU_ONLY,
  menuTools,
  toolDisabled,
  TOOLS,
  type RowTool,
  type ToolbarWidths,
} from './editorToolbar'

describe("the editor's history", () => {
  it('undoes and redoes, and a new change forgets the steps forward', () => {
    let h = historyOf(1)
    expect(canUndo(h)).toBe(false)
    h = commit(h, 2)
    h = commit(h, 3)
    h = undo(h)
    expect(h.present).toBe(2)
    expect(canRedo(h)).toBe(true)
    h = redo(h)
    expect(h.present).toBe(3)
    h = undo(undo(h))
    h = commit(h, 9)
    expect(h.present).toBe(9)
    expect(canRedo(h)).toBe(false)
    expect(undo(h).present).toBe(1)
  })

  it('takes the same layout again as no change', () => {
    const h = commit(historyOf({ a: 1 }), { a: 1 })
    expect(canUndo(h)).toBe(false)
    expect(undo(historyOf(1))).toEqual(historyOf(1))
    expect(redo(historyOf(1))).toEqual(historyOf(1))
  })
})

describe("the editor's toolbar on a phone", () => {
  // The touch density's Kit buttons, measured on the frames (Ridisegno 20): an icon alone 48,
  // «Togli» (icon and words) 103, «Altro» 48, «Salva» 109; 8 between two buttons.
  const widths: ToolbarWidths = {
    tools: { undo: 48, redo: 48, add: 48, size: 48, opacity: 48, behaviour: 48, remove: 103 },
    more: 48,
    save: 109,
    gap: 8,
  }
  /** The row's width on a phone `w` px wide: the card 16 px from each edge, its 16 px padding. */
  const inside = (w: number) => w - 2 * 16 - 2 * 16

  const used = (shown: readonly string[]) => {
    const parts = [
      ...shown.map(t => widths.tools[t as keyof ToolbarWidths['tools']]),
      widths.more,
      widths.save,
    ]
    return parts.reduce((a, b) => a + b, 0) + widths.gap * (parts.length - 1)
  }

  for (const phone of [320, 360, 393, 430, 740, 852]) {
    it(`never overflows at ${phone} px, and loses nothing`, () => {
      const fit = fitToolbar(inside(phone), widths)
      expect(used(fit.shown)).toBeLessThanOrEqual(inside(phone))
      expect([...fit.shown, ...fit.more].sort()).toEqual([...TOOLS].sort())
    })
  }

  it('keeps undo and redo longest, and moves the rare actions first', () => {
    expect(fitToolbar(inside(320), widths)).toEqual({
      shown: ['undo'],
      more: ['redo', 'add', 'size', 'opacity', 'behaviour', 'remove'],
    })
    // Frames r07-c06-…-p (393): undo, redo, «Altro», «Salva»; -l (852): every tool.
    expect(fitToolbar(inside(393), widths).shown).toEqual(['undo', 'redo'])
    expect(fitToolbar(inside(852), widths)).toEqual({ shown: [...TOOLS], more: [] })
    expect(fitToolbar(inside(560), widths)).toEqual({
      shown: ['undo', 'redo', 'add', 'size', 'opacity'],
      more: ['behaviour', 'remove'],
    })
  })
})

describe("the editor's tools on a screen", () => {
  const base = {
    canUndo: true,
    canRedo: false,
    picked: true,
    screenPicked: true,
    canRemove: false,
    canAdd: true,
  }
  it('keeps the size and disables what a screen cannot have', () => {
    expect(toolDisabled('size', base)).toBe(false)
    expect(toolDisabled('opacity', base)).toBe(true)
    expect(toolDisabled('behaviour', base)).toBe(true)
    expect(toolDisabled('remove', base)).toBe(true)
    expect(toolDisabled('opacity', { ...base, screenPicked: false })).toBe(false)
    expect(toolDisabled('redo', base)).toBe(true)
  })
})

describe("the editor's tools with nothing picked (#140)", () => {
  const none = {
    canUndo: false,
    canRedo: false,
    picked: false,
    screenPicked: false,
    canRemove: false,
    canAdd: true,
  }
  const control = { ...none, picked: true, canRemove: true }
  const screen = { ...none, picked: true, screenPicked: true }
  const phoneMore: RowTool[] = ['add', 'size', 'opacity', 'behaviour', 'remove']

  it('acts on no element', () => {
    for (const tool of ['size', 'opacity', 'behaviour', 'remove'] as const)
      expect(toolDisabled(tool, { ...none, canRemove: true })).toBe(true)
    expect(toolDisabled('add', none)).toBe(false)
    expect(toolDisabled('reset', none)).toBe(false)
  })

  // Frames «Altro», niente scelto / schermo scelto: «Aggiungi», then «Dimensione» for a screen;
  // «Ripristina…» and «Esci senza salvare» after the separator (MENU_ONLY) whatever is picked.
  it("puts «Altro»'s layout items first, then what the picked element can use", () => {
    expect(menuTools(phoneMore, none)).toEqual(['add'])
    expect(menuTools(phoneMore, screen)).toEqual(['add', 'size'])
    expect(menuTools(phoneMore, control)).toEqual(['add', 'size', 'opacity', 'behaviour', 'remove'])
    expect(MENU_ONLY).toEqual(['reset', 'discard'])
  })

  it('ties the reason under the row only to the row tools a picked screen cannot use', () => {
    const wide: RowTool[] = ['undo', 'redo', 'add', 'size', 'opacity', 'behaviour', 'remove']
    expect(lockedForScreen(wide, true)).toEqual(['opacity', 'behaviour', 'remove'])
    expect(lockedForScreen(wide, false)).toEqual([])
    // The narrow phone's row: those tools are in «Altro», whose note says why.
    expect(lockedForScreen(['undo', 'redo'], true)).toEqual([])
  })

  it('keeps a disabled layout item in its place', () => {
    const more: RowTool[] = ['redo', ...phoneMore]
    expect(menuTools(more, none)).toEqual(['redo', 'add'])
  })
})
