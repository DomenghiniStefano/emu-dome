// Whether a setting the search found is drawn on its page. It is not for a «Controller e tastiera»
// setting no view draws with these devices (controls/rows.ts), nor for the sync's while signed out
// («Cosa sincronizzare» asks for the sign-in): the results keep such a setting's own row, so it can
// still be changed.
import { controlsPlace } from '@/components/controls/rows'
import { CLOUD_PAGE } from '@/components/shell/route'
import type { SettingEntry } from '@/emu'
import { PAD } from './settingsNav'

export function drawnOnPage(
  e: SettingEntry,
  has: { pad: boolean; keyboard: boolean; signedIn: boolean },
): boolean {
  if (e.page === PAD) return controlsPlace(e.key, has) !== null
  // The Cloud's actions are the page's own (the account) or open their page themselves.
  if (e.page === CLOUD_PAGE) return e.kind.type === 'action' || has.signedIn
  return true
}
