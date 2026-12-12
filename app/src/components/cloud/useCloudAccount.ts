// Signing in to Google and out (Trello #31): «Accedi con Google» opens the system browser and
// waits for the redirect (the browser page's two texts come from here, in the UI language);
// «Esci» forgets the sign-in on this device. Each answer is the new status. Each button turns
// while its call runs; a second press is ignored, and every attempt says how it ended.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu } from '@/emu'
import { applyStatus, userAction } from './cloudState'

export function useCloudAccount() {
  const { t } = useI18n()
  /** The browser is open, waiting for the user to finish there. */
  const signingIn = ref(false)
  /** «Esci» is running (the grant revoked at Google). */
  const signingOut = ref(false)

  async function signIn() {
    if (signingIn.value) return
    signingIn.value = true
    try {
      await userAction(async () =>
        applyStatus(await emu.cloud.signIn(t('cloud.browser.done'), t('cloud.browser.failed'))),
      )
    } finally {
      signingIn.value = false
    }
  }

  async function signOut() {
    if (signingOut.value) return
    signingOut.value = true
    try {
      // «Esci» is the one signed-out answer that is the truth, not a flag yet to be read.
      await userAction(async () => applyStatus(await emu.cloud.signOut(), true))
    } finally {
      signingOut.value = false
    }
  }

  return { signingIn, signingOut, signIn, signOut }
}
