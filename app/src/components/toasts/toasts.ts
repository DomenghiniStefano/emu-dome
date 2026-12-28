import { SnackbarTone, type SnackbarItem } from '@/design-system/components/snackbar'

/** What a toast says: a notice, or an error (a Snackbar in the Error tone: 8 s, or until closed
 * with its retry). */
export const ToastKind = {
  Info: 'info',
  Error: 'error',
} as const
export type ToastKind = (typeof ToastKind)[keyof typeof ToastKind]

/**
 * The toasts to show. In streamer mode, over a game, a notice is held back (the notification list
 * keeps what it recorded); an error stays, since it may ask the user to act (a save that failed).
 */
export function visibleToasts(
  list: readonly Toast[],
  where: { inGame: boolean; streamer: boolean },
): readonly Toast[] {
  if (!where.inGame || !where.streamer) return list
  return list.filter(t => t.kind === ToastKind.Error)
}

/** The sections' room in the phone's shell (components/shell/useShellArea.ts), in CSS px. */
export interface ToastArea {
  left: number
  right: number
  bottom: number
}

/**
 * Where a bar placed over the sections sits in the phone's shell (#142, cloud/CloudPushBars):
 * across the sections' room, 12 above the room's bottom edge: the tab bar upright, the window's
 * bottom on its side, never over the side column.
 */
export function toastAreaStyle(area: ToastArea): Record<string, string> {
  return {
    left: `${area.left}px`,
    right: `${area.right}px`,
    bottom: `calc(${area.bottom}px + var(--spacing-3))`,
  }
}

/** A Snackbar's one action (G17 «Caricato lo slot N · Annulla»): it closes it when pressed. */
export interface ToastAction {
  label: string
  /** Its accessible name, when the label alone does not say what it undoes. */
  name?: string
  run: () => void
}
export interface ToastOptions {
  /** One per source: a toast with the key of the one shown (or waiting) takes its place, so an
   * «Annulla» never outlives the change it undoes (a second save, a slider's next step). */
  key?: string
  /** A second, quieter part of the text (G17 with a controller: «Annulla dal menu rapido»). */
  note?: string
  action?: ToastAction
  /** Its «Annulla» is somewhere else (the quick menu, the X key in TV): it stays as long as one
   * with an action. */
  undoable?: boolean
  /** A system event («Controller collegato»): it replaces a plain outcome on screen (Kit
   * «Snackbar», «Durata e coda»). */
  system?: boolean
  /** The open game the toast is about (its id; «Annulla» of a load, «Usa come copertina»): it
   * goes when that game closes or another opens, and its action runs only for it (rule 7). */
  game?: string
  /** Runs once the toast is gone, shown or dropped, its action pressed or not («Scollega»: no
   * «Annulla» any more, #471). */
  gone?: () => void
}

/** One toast in the list (`composables/useToasts.ts`), already translated. */
export interface Toast extends ToastOptions {
  id: number
  text: string
  kind: ToastKind
}

/** Whether a toast is still about the game open now (`openGame`: its id, null with none). */
export const stillCurrent = (t: Pick<Toast, 'game'>, openGame: string | null): boolean =>
  t.game === undefined || t.game === openGame

/** The Snackbar a toast becomes (Kit «Snackbar»: one line, the note after a middle dot); a game's
 * action does nothing once `openGame()` is no longer its game. */
export function snackbarOf(t: Toast, openGame: () => string | null = () => null): SnackbarItem {
  const action = t.action
  return {
    key: t.key,
    text: t.note ? `${t.text} · ${t.note}` : t.text,
    tone: t.kind === ToastKind.Error ? SnackbarTone.Error : SnackbarTone.Neutral,
    action: action && {
      label: action.label,
      name: action.name,
      run: () => {
        if (stillCurrent(t, openGame())) action.run()
      },
    },
    undoable: t.undoable,
    system: t.system,
    gone: t.gone,
  }
}
