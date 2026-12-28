// T01: the Cloud's state under its name in the categories (the phone's list, the SideNav), as the
// Cloud page's status card titles it («Sincronizzato oggi, 11:06», a transfer, a failure, the games
// to choose or still to send). Nothing before the sign-in, or while it is not known.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { errorText, whenLabel } from '@/i18n/labels'
import { bannerError, midSentence, statusLine, transferKey } from '@/components/cloud/cloud'
import { cloud, gameTitle, signInState } from '@/components/cloud/cloudState'

export function useCloudNavLine() {
  const { t } = useI18n()
  return computed<string | undefined>(() => {
    const s = cloud.status
    if (!s || signInState(s, cloud.statusChecked) !== 'in') return undefined
    const l = statusLine(s, cloud.progress)
    switch (l.kind) {
      case 'transfer':
        return t(transferKey(l), { title: l.title ?? (l.game ? gameTitle(l.game) : '') })
      case 'error': {
        const own = bannerError(l.error)
        return own ? t(`cloud.banner.error.${own}.title`) : errorText(l.error)
      }
      case 'conflicts':
      case 'pending':
        return t(`cloud.status.${l.kind}`, { n: l.n }, l.n)
      case 'synced':
        return t('cloud.banner.synced', { when: midSentence(whenLabel(l.at), l.at) })
      case 'busy':
      case 'never':
        return t(`cloud.status.${l.kind}`)
    }
    return undefined
  })
}
