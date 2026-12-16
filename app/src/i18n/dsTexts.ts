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
  // Ridisegno 08
  settingModified: t('ds.setting.modified'),
  settingReset: t('ds.setting.reset'),
  settingResetName: t('ds.setting.resetName', { name: '{name}' }),
  bindHeadGame: t('ds.bind.head.game'),
  bindHeadController: t('ds.bind.head.controller'),
  bindHeadAction: t('ds.bind.head.action'),
  bindHeadKey: t('ds.bind.head.key'),
  bindListening: t('ds.bind.listening'),
  bindMove: t('ds.bind.move'),
  bindSwap: t('ds.bind.swap'),
  bindCancel: t('ds.bind.cancel'),
  bindSoon: t('ds.bind.soon'),
  bindDsOnly: t('ds.bind.dsOnly'),
  bindKeyboardOnly: t('ds.bind.keyboardOnly'),
  testerTitle: t('ds.tester.title'),
  testerIdle: t('ds.tester.idle'),
  // The names go in at their places, drawn by the card: the placeholders come back as they are.
  testerLast: t('ds.tester.last', { button: '{button}', action: '{action}' }),
  testerNothing: t('ds.tester.nothing'),
  testerExit: t('ds.tester.exit', { key: '{key}' }),
  padMenu: t('ds.pad.menu'),
  // Ridisegno 07
  settingInherited: t('ds.setting.inherited', { level: '{level}' }),
  settingUseLevel: t('ds.setting.useLevel', { level: '{level}' }),
  settingUseLevelName: t('ds.setting.useLevelName', { level: '{level}', name: '{name}' }),
  orderEdit: t('ds.order.edit'),
  orderHint: t('ds.order.hint'),
  orderMore: t('ds.order.more', { name: '{name}' }),
  orderUp: t('ds.order.up'),
  orderDown: t('ds.order.down'),
  scopeLabel: t('ds.scope.label'),
  scopeChangedOnly: t('ds.scope.changedOnly'),
  scopeAppWide: t('ds.scope.appWide'),
  scopeConsole: t('ds.scope.console', { name: '{name}' }),
  // Ridisegno 10
  slotEmpty: t('ds.slot.empty'),
  qsetPrevious: t('ds.qset.previous', { name: '{name}' }),
  qsetNext: t('ds.qset.next', { name: '{name}' }),
  qsetTrial: t('ds.qset.trial'),
  conflictNewest: t('ds.conflict.newest'),
  conflictKeep: t('ds.conflict.keep'),
  conflictKeepName: t('ds.conflict.keepName', { name: '{name}' }),
  qmResume: t('ds.qm.resume'),
  qmResumeName: t('ds.qm.resumeName'),
})
