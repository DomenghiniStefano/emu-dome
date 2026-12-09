// E04's «Apri la cartella»: where it is offered. Pure, so the rule is tested.
import type { SettingDevice } from '@/emu'

/** The folder of the saves opens in a file manager: the desktop only (Windows, Linux). A phone
 * has no folder worth showing, and while the device is not known yet nothing is offered. */
export function canOpenSaveFolder(device: SettingDevice | null): boolean {
  return device === 'desktop'
}
