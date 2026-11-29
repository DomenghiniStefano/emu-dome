// EmuDome's folder on Google Drive (docs/decisions.md, «EmuDome's folder on Drive»): what the
// folder question and the Cloud section's folder row decide. Pure, tested. The name's rule
// (trimmed, not empty) is Rust's (`emudome_sync::root::clean_name`); here only whether the
// button can send it.
import type { CloudFolder } from '@/emu'

/** Whether the typed name can be sent: something left once trimmed. */
export const nameReady = (text: string): boolean => text.trim() !== ''

/** The folder chosen first: the one in use, else the first found (the oldest: EmuDome's own pick
 * when the question is put off). */
export function firstChoice(folders: CloudFolder[]): string | null {
  return (folders.find(f => f.current) ?? folders[0])?.id ?? null
}
