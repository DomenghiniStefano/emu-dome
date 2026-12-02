// The screens as the user sees them (Trello #163): the lid where the user asked it to go while
// Rust has not answered yet. Pure, so the quick menu's rows and the G15 card can be tested
// without the app's bridge; `useScreenStatus.ts` keeps the asked state.
import type { ScreenStatus } from '@/emu'

/** `lidAsked` null: nothing asked, the status as Rust has it. */
export function shownScreens(
  status: ScreenStatus | null,
  lidAsked: boolean | null,
): ScreenStatus | null {
  if (!status || lidAsked === null) return status
  return { ...status, lidClosed: lidAsked }
}
