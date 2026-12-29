// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { SnackbarTone } from '@/design-system/components/snackbar'
import {
  ToastKind,
  snackbarOf,
  stillCurrent,
  toastAreaStyle,
  visibleToasts,
  type Toast,
} from './toasts'

describe('toastAreaStyle', () => {
  it('spans the sections room and keeps 12 above its bottom edge (#142)', () => {
    // Upright: the whole width, above a 60 px tab bar.
    expect(toastAreaStyle({ left: 0, right: 0, bottom: 60 })).toEqual({
      left: '0px',
      right: '0px',
      bottom: 'calc(60px + var(--spacing-3))',
    })
    // On its side, the column on the left: it starts past it.
    expect(toastAreaStyle({ left: 98, right: 24, bottom: 0 }).left).toBe('98px')
  })
})

describe('snackbarOf', () => {
  it('a notice is a neutral Snackbar, its note after a middle dot, its action kept', () => {
    const run = vi.fn()
    const item = snackbarOf({
      id: 0,
      text: 'Slot 2 loaded',
      kind: ToastKind.Info,
      note: 'Undo from the quick menu',
      action: { label: 'Undo', run },
      system: true,
      key: 'qm-save',
    })
    expect(item).toMatchObject({
      key: 'qm-save',
      text: 'Slot 2 loaded · Undo from the quick menu',
      tone: SnackbarTone.Neutral,
      action: { label: 'Undo' },
      system: true,
    })
    item.action?.run()
    expect(run).toHaveBeenCalledOnce()
  })
  it('a game’s action runs only while that game is the one open (rule 7)', () => {
    const run = vi.fn()
    let open: string | null = 'gba:01'
    const t = { id: 2, text: 'Slot 2 loaded', kind: ToastKind.Info, game: 'gba:01' }
    const item = snackbarOf({ ...t, action: { label: 'Undo', run } }, () => open)
    open = 'nds:02'
    item.action?.run()
    open = null
    item.action?.run()
    expect(run).not.toHaveBeenCalled()
    open = 'gba:01'
    item.action?.run()
    expect(run).toHaveBeenCalledOnce()
    expect(stillCurrent(t, 'gba:01')).toBe(true)
    expect(stillCurrent(t, null)).toBe(false)
    expect(stillCurrent({}, null)).toBe(true)
  })
  it('an error is an Error Snackbar', () => {
    expect(snackbarOf({ id: 1, text: 'Save failed', kind: ToastKind.Error }).tone).toBe(
      SnackbarTone.Error,
    )
  })
})

describe('visibleToasts', () => {
  const list: Toast[] = [
    { id: 0, text: 'Slot 2 loaded', kind: ToastKind.Info },
    { id: 1, text: 'Save failed', kind: ToastKind.Error },
  ]
  it('shows everything outside streamer mode, in the shell or over a game', () => {
    expect(visibleToasts(list, { inGame: true, streamer: false })).toEqual(list)
    expect(visibleToasts(list, { inGame: false, streamer: true })).toEqual(list)
  })
  it('holds notices back over a game in streamer mode, and keeps the errors', () => {
    expect(visibleToasts(list, { inGame: true, streamer: true })).toEqual([list[1]])
  })
})
