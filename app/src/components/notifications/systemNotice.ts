// A notice as a system notification (#386 part 2): what the interface hands to Rust when a notice
// arrives while EmuDome is not in front (`notifications_toast`): its words, its game's name and
// its action's button. Saves not uploaded have their own (#195, push_notices.rs, with «Riprova»);
// a notice already read has none. Pure.
import type { Notification } from '@/emu'
import type { NoticeAction, NoticeView } from './notifications'

export interface SystemNotice {
  id: number
  title: string
  text: string
  game: string | null
  action: NoticeAction | null
  actionLabel: string | null
}

export function systemNotice(
  n: Notification,
  view: NoticeView,
  action: NoticeAction | null,
  label: (a: NoticeAction) => string,
): SystemNotice | null {
  if (n.read || n.notice.kind === 'savesNotUploaded') return null
  return {
    id: n.id,
    title: view.title,
    text: view.text,
    game: view.gameTitle,
    action,
    actionLabel: action ? label(action) : null,
  }
}
