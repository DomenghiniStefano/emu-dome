// The design system's own words (design-system/lib/texts.ts), from the `ds.*` texts: provided once
// at the mount (main.ts). Read through `t` each time, so a change of language reaches them.
import type { DsTexts } from '@/design-system/lib/texts'
import { t } from '@/i18n'

export const dsTexts = (): DsTexts => ({
  inputClear: t('ds.input.clear'),
  inputPrevious: t('ds.input.previous'),
  inputNext: t('ds.input.next'),
  captureEmpty: t('ds.capture.empty'),
  captureListening: t('ds.capture.listening'),
  captureChange: t('ds.capture.change'),
  captureCancelKeyboard: t('ds.capture.cancelKeyboard'),
  captureCancelController: t('ds.capture.cancelController'),
  // Ridisegno 05: the overlays.
  close: t('ds.overlay.close'),
  bannersMore: (n: number) => t('ds.banners.more', { n }, n),
})
