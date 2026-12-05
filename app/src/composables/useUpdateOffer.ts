// The new version offered and its «Aggiorna l’app», shared by X06's card (desktop, TV) and the
// phone's notifications page (#212), where the update is its notification's action instead of a
// card over the tab bar. One press: the button turns at once (Button `loading`) and stays busy
// while the update downloads or installs; a second press is ignored. `install` answers at once and
// the state comes on `updates://changed`; a refusal leaves no state behind, so the button goes
// back to the offer.
import { computed, ref, watch } from 'vue'
import { useUpdates } from '@/composables/useUpdates'
import { installing, stateVersion } from '@/lib/updates'

export function useUpdateOffer() {
  const { status, later, install } = useUpdates()

  /** «Aggiorna l’app» was pressed: the offer stays while the update downloads or installs. */
  const pressed = ref(false)
  const state = computed(() => status.value?.state ?? null)
  const busy = computed(() => !!state.value && installing(state.value))
  /** The version offered or on its way; null when there is none. */
  const version = computed(() => (state.value ? stateVersion(state.value) : null))
  /** The offer is shown: offered (not put off), or pressed and still busy. */
  const shown = computed(
    () => !!version.value && (!!status.value?.prompt || (pressed.value && busy.value)),
  )
  // A failure (or a newer offer) ends the wait: the offer shows again or goes.
  watch(busy, b => {
    if (!b) pressed.value = false
  })

  async function restart() {
    if (pressed.value) return
    pressed.value = true
    await install()
    if (!busy.value) pressed.value = false
  }

  /** The update goes through Google Play's page (Android, #215): the note says so. */
  const store = computed(() => !!status.value?.store)

  return { version, busy, pressed, shown, store, later, restart }
}
