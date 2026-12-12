// The Cloud section's games (#190): the shared list (cloudState.ts, one read of Drive for every
// screen: the last one while fresh, else read when the section opens; again with «Aggiorna» or
// when it was forgotten, another folder), and the rows' three actions (useGameFileActions: the
// same as the details', a toast at every end). «Aggiorna» says when the list was read again.
import { computed, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useToasts } from '@/composables/useToasts'
import { needsGamesRead } from './cloudGames'
import { cloud, ensureGames, failCloud, loadGames, userAction } from './cloudState'
import { useGameFileActions } from './useGameFileActions'

export function useCloudGames() {
  const { t } = useI18n()
  const toasts = useToasts()
  const { busy, act, cancel } = useGameFileActions()

  async function open() {
    try {
      await ensureGames()
    } catch (e) {
      failCloud(e)
    }
  }
  onMounted(() => {
    if (cloud.status?.signedIn) void open()
  })
  // The loading line always has a read behind it (#404): the list forgotten while the section is
  // open (another folder chosen, the sign-in flipped), or a read dropped because a row was
  // answered first, leaves no read running, so the next one starts here. It changes only when a
  // read ends or is dropped, and a failed one stops it (`gamesError`), so it never loops.
  const unread = computed(() =>
    needsGamesRead({
      signedIn: cloud.status?.signedIn ?? false,
      loaded: cloud.gamesLoaded,
      loading: cloud.gamesLoading,
      failed: cloud.gamesError !== null,
    }),
  )
  watch(unread, now => {
    if (now) void open()
  })

  /** «Aggiorna», and «Riprova» after a first read failed: the user asked, so a failure is told
   * again, and a read that went through says so. */
  async function refresh() {
    if (await userAction(loadGames)) toasts.notify(t('cloud.games.refreshed'))
  }

  return { busy, act, cancel, refresh }
}
