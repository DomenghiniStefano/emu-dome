// The second line of a backup's row: why it was made and, for a conflict's copy that holds more
// than the in-game save, what restoring it puts back. Pure.
import type { MessageKey } from '@/i18n/typed'
import type { GameSaves } from '@/emu'

type Backup = GameSaves['backups'][number]

export function backupSub(
  b: Backup,
  t: (key: MessageKey) => string,
  slotName: (slot: number) => string,
): string {
  const reason = t(`saves.reason.${b.reason}`)
  if (b.reason !== 'conflict' || (!b.slots.length && !b.otherFiles)) return reason
  const parts = [
    ...(b.inGame ? [t('saves.inGameCard')] : []),
    // The automatic saves share one name.
    ...new Set(b.slots.map(slotName)),
    ...(b.otherFiles ? [t('saves.otherFiles')] : []),
  ]
  return `${reason} · ${parts.join(', ')}`
}
