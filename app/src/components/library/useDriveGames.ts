// The Library's games only on Google Drive (E02): the Cloud's shared list, read once when signed
// in (useCloudGames: a failure is told), and «Scarica», the same download as the Cloud's rows and
// the details (useGameFileActions: progress, its X, a toast at every end).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { CloudGame } from '@/emu'
import type { RemoteDownload } from '@/design-system/components/game'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { transferShare } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { useCloudGames } from '@/components/cloud/useCloudGames'
import { gameTransfer } from '@/components/cloud/useGameFileActions'
import { library } from '@/lib/library'
import { driveOnly } from './driveGames'

export function useDriveGames() {
  const { t } = useI18n()
  const { busy, act, cancel } = useCloudGames()
  const { touchDensity } = useDeviceLayout()
  /** The phone's words («questo telefono»). */
  const phone = computed(() => touchDensity.value && !uiMode.tv)

  const games = computed(() =>
    cloud.status?.signedIn ? driveOnly(cloud.games, library.games) : [],
  )

  /** Drive has not said yet what it holds: `unknown` while the sign-in is being read, `reading`
   * while the first list is; null once it answered or failed. */
  const pending = computed(() => {
    if (cloud.status?.signedIn)
      return !cloud.gamesLoaded && cloud.gamesError === null ? 'reading' : null
    return cloud.statusChecked ? null : 'unknown'
  })

  function download(g: CloudGame): RemoteDownload {
    const here = t(phone.value ? 'cloud.here.phone' : 'cloud.here.desk')
    const named = (action: string) => t('cloud.games.named', { action, title: g.title })
    const moving = gameTransfer(g.id)
    return {
      name: named(t('cloud.games.downloadHere', { here })),
      words: t('library.drive.download'),
      busy: busy(g.id) && moving === null,
      stop: moving?.stoppable
        ? { name: named(t('cloud.transfer.cancel')), words: t('cloud.transfer.cancel') }
        : undefined,
    }
  }

  /** The share of `g`'s file moved; undefined while none moves, null while unknown. */
  function share(g: CloudGame): number | null | undefined {
    const progress = cloud.transfers[g.id]
    return progress ? transferShare(progress) : undefined
  }

  return {
    games,
    pending,
    download,
    share,
    start: (g: CloudGame) => act(g.id, g.title, 'download'),
    stop: (g: CloudGame) => cancel(g.id),
  }
}
