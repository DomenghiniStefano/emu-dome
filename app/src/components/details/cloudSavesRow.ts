// The game details' Cloud row (#190), first in «Salvataggi»: what it says about one game's saves
// and which action it offers, from the backend's `CloudSaves` (this device's own sync state,
// never a Drive call). Pure: the time comes in as `when`.
import type { CloudSaves } from '@/emu'
import type { Message } from '@/i18n/message'

/** The row's action: «Sincronizza ora», «Invia ora», «Scegli» (G04), or the way to Cloud. */
export type CloudRowAction = 'sync' | 'send' | 'choose' | 'cloud'

/** How the row's icon is coloured: sent, something to do, nothing yet. */
export type CloudRowTone = 'ok' | 'warn' | 'quiet'

export interface CloudRowView {
  tone: CloudRowTone
  title: Message
  line: Message
  action: CloudRowAction
}

/** The row for `saves`; null: no row (no sync in this build, or the saves sync is off). */
export function cloudSavesView(
  saves: CloudSaves,
  when: (at: number) => string,
): CloudRowView | null {
  const notYet: Message = { key: 'details.cloud.notYet' }
  switch (saves.state) {
    case 'hidden':
      return null
    case 'synced':
      return {
        tone: 'ok',
        title: { key: 'details.cloud.synced' },
        line:
          saves.at === null
            ? notYet
            : { key: 'details.cloud.sentAt', params: { when: when(saves.at) } },
        action: 'sync',
      }
    case 'pending':
      return {
        tone: 'warn',
        title: { key: 'details.cloud.pending' },
        line:
          saves.at === null
            ? notYet
            : { key: 'details.cloud.changedSince', params: { when: when(saves.at) } },
        action: 'send',
      }
    case 'conflict':
      return {
        tone: 'warn',
        title: { key: 'details.cloud.conflict' },
        line:
          saves.device === null
            ? { key: 'details.cloud.conflictUnnamed' }
            : { key: 'details.cloud.conflictWith', params: { device: saves.device } },
        action: 'choose',
      }
    case 'signedOut':
      return {
        tone: 'quiet',
        title: { key: 'details.cloud.never' },
        line: { key: 'details.cloud.signIn' },
        action: 'cloud',
      }
    case 'never':
      return { tone: 'quiet', title: { key: 'details.cloud.never' }, line: notYet, action: 'send' }
  }
}
