// The Cloud section's games (#190): the shared list (cloudState.ts, one read of Drive for every
// screen: the last one while fresh, else read when the section opens; again with «Aggiorna» or
// when it was forgotten, another folder), and the rows' three actions (useGameFileActions: the
// same as the details', a toast at every end). «Aggiorna» says when the list was read again.
import { computed, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useToasts } from '@/composables/useToasts'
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
  onMounted(open)
  // The list forgotten while the section is open (another folder chosen): read the new one.
  const forgotten = computed(() => (cloud.status?.signedIn ?? false) && !cloud.gamesLoaded)
  watch(forgotten, gone => {
    if (gone && !cloud.gamesLoading && cloud.gamesError === null) void open()
  })

  /** «Aggiorna», and «Riprova» after a first read failed: the user asked, so a failure is told
   * again, and a read that went through says so. */
  async function refresh() {
    if (await userAction(loadGames)) toasts.notify(t('cloud.games.refreshed'))
  }

  return { busy, act, cancel, refresh }
}
