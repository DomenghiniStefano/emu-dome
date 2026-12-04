// The words of the system notifications of the saves going up (#195), handed to the backend at
// start and on a change of language (`emu.cloud.noticeTexts`): it shows them while the interface
// may not run (Android in the background, the window hidden while a quit waits for the pushes).
// `{title}` stays in them for the backend to fill. A failure's text is its error's own when that
// needs no value, else `cloud.notice.failedOther`.
import type { CloudNoticeTexts } from '@/emu'
import { CAUSE_CODES, REASON_CODES } from '@/i18n/causes'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The Drive error codes whose text needs no value (no cause, no reason). */
export const plainCloudCodes = (codes: readonly string[]): string[] =>
  codes.filter(c => c.startsWith('cloud') && !(c in CAUSE_CODES) && !(c in REASON_CODES))

export function noticeTexts(t: Translate, codes: readonly string[]): CloudNoticeTexts {
  const title = { title: '{title}' }
  return {
    pushing: t('cloud.notice.pushing', title),
    failed: t('cloud.notice.failed', title),
    errors: Object.fromEntries(plainCloudCodes(codes).map(c => [c, t(`errors.${c}`)])),
    failedOther: t('cloud.notice.failedOther'),
    retry: t('cloud.notice.retry'),
  }
}
