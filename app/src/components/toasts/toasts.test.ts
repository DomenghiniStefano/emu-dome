import { describe, expect, it } from 'vitest'
import { ToastKind, toastAreaStyle, toastDuration, visibleToasts, type Toast } from './toasts'

describe('toastAreaStyle', () => {
  it('spans the sections room and keeps 12 above its bottom edge (#142)', () => {
    // Upright: the whole width, above a 60 px tab bar.
    expect(toastAreaStyle({ left: 0, right: 0, bottom: 60 })).toEqual({
      left: '0px',
      right: '0px',
      bottom: 'calc(60px + var(--spacing-legacy-12))',
    })
    // On its side, the column on the camera's left: the stack starts past it.
    expect(toastAreaStyle({ left: 98, right: 24, bottom: 0 }).left).toBe('98px')
  })
})

describe('toastDuration', () => {
  it('keeps a notice 2 s, in game or not', () => {
    expect(toastDuration(ToastKind.Info, false)).toBe(2000)
    expect(toastDuration(ToastKind.Info, true)).toBe(2000)
  })
  it('keeps an error 5 s outside the game, 2 s in it', () => {
    expect(toastDuration(ToastKind.Error, false)).toBe(5000)
    expect(toastDuration(ToastKind.Error, true)).toBe(2000)
  })
  it('takes the duration asked', () => {
    expect(toastDuration(ToastKind.Info, true, 5000)).toBe(5000)
    expect(toastDuration(ToastKind.Error, false, 0)).toBe(0)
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
