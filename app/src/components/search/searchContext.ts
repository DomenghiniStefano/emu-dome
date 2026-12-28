// What can be chosen in the search everywhere (X01, #32). It opens from the shell, with no game
// open, so a controller shortcut acts on a game that is not there: only the keyboard's fullscreen
// runs (X05). Pure: the reason is a Message, said by useSearchSources.
import type { Message } from '@/i18n/message'
import type { KeyAction } from '@/lib/keyboard'

/** Why the action `id` cannot run, or null when it can. */
export function actionReason(id: KeyAction): Message | null {
  return id === 'fullscreen' ? null : { key: 'search.needsGame' }
}
