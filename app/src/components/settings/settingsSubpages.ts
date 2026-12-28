// The pages under Impostazioni › Salvataggi and › Cloud (#497's components), shown in the page's
// place: which one a route, a row's jump or a found row opens. Pure; SettingsView carries them out.
import type { SettingKey } from '@/emu'
import type { CloudPage } from '@/components/cloud/CloudSettingsPage.vue'
import { CLOUD_PAGE, SAVES_PAGE, type Jump, type SettingsSub } from '@/components/shell/route'

/** «Tutti i salvataggi», «Importa un salvataggio» (V05), or one of the Cloud page's four. */
export type Subpage = 'allSaves' | 'importSave' | CloudPage

const CLOUD_PAGES: readonly CloudPage[] = ['games', 'sync', 'devices', 'activity']
export const isCloudPage = (s: Subpage): s is CloudPage => CLOUD_PAGES.some(p => p === s)

/** The subpage a route opens (another screen's button: a game's «Importa…», a notice). */
export const ROUTE_SUBPAGES: Record<SettingsSub, Subpage> = {
  allSaves: 'allSaves',
  importSave: 'importSave',
  cloudGames: 'games',
  cloudSync: 'sync',
}

/** A row's jump that lands under a Settings page: carried out here, not by the shell, so that its
 * B comes back to the row (`saves.import`, `cloud.sgames`). */
export const LOCAL_JUMPS: Partial<Record<Jump, { page: string; sub: Subpage }>> = {
  importSave: { page: SAVES_PAGE, sub: 'importSave' },
  cloudGames: { page: CLOUD_PAGE, sub: 'games' },
  syncSettings: { page: CLOUD_PAGE, sub: 'sync' },
}

/**
 * The Cloud page draws #497's page, not the catalogue's rows: a Cloud row found by the search
 * opens the subpage that holds it («Giochi su Google Drive» for `cloud.sgames`, «Cosa
 * sincronizzare» for what and when), the account and its space the page itself (null).
 */
export function subpageForRow(key: SettingKey): Subpage | null {
  if (key === 'cloud.sgames') return 'games'
  if (key === 'cloud.acct' || key === 'cloud.space') return null
  return key.startsWith(`${CLOUD_PAGE}.`) ? 'sync' : null
}

/** A block of the catalogue's rows that #497's page draws itself: Salvataggi's `manage`
 * (`saves.import`, the «Importa un salvataggio…» row of SavesSettingsPage). */
export const drawnByPage = (page: string, section: string): boolean =>
  page === SAVES_PAGE && section === 'manage'
