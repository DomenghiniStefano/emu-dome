import { describe, expect, it } from 'vitest'
import { SnackbarTone } from '@/design-system/components/snackbar'
import { ToastKind, snackbarOf, toastAreaStyle, visibleToasts, type Toast } from './toasts'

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
    const run = () => {}
    expect(
      snackbarOf({
        id: 0,
        text: 'Slot 2 loaded',
        kind: ToastKind.Info,
        note: 'Undo from the quick menu',
        action: { label: 'Undo', run },
        system: true,
      }),
    ).toEqual({
      text: 'Slot 2 loaded · Undo from the quick menu',
      tone: SnackbarTone.Neutral,
      action: { label: 'Undo', run },
      system: true,
    })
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
