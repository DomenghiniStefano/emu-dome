import { SnackbarTone, type SnackbarItem } from '@/design-system/components/snackbar'

/** What a toast says: a notice, or an error (a Snackbar in the Error tone, which stays until
 * closed). */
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
 * Where a bar placed like the old toasts sits in the phone's shell (#142, cloud/CloudPushBars):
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
  run: () => void
}
export interface ToastOptions {
  /** A second, quieter part of the text (G17 with a controller: «Annulla dal menu rapido»). */
  note?: string
  action?: ToastAction
  /** A system event («Controller collegato»): it replaces a plain outcome on screen (Kit
   * «Snackbar», «Durata e coda»). */
  system?: boolean
}

/** One toast in the list (`composables/useToasts.ts`), already translated. */
export interface Toast extends ToastOptions {
  id: number
  text: string
  kind: ToastKind
}

/** The Snackbar a toast becomes (Kit «Snackbar»: one line, the note after a middle dot). */
export function snackbarOf(t: Toast): SnackbarItem {
  return {
    text: t.note ? `${t.text} · ${t.note}` : t.text,
    tone: t.kind === ToastKind.Error ? SnackbarTone.Error : SnackbarTone.Neutral,
    action: t.action,
    system: t.system,
  }
}
