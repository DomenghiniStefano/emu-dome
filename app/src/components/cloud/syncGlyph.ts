// G14's glyph (CloudSyncSign): the cloud pulsing while saves go up or a sync runs, a tick for a
// moment once a push is done. Icon components, so a Button's `icon` takes them and sizes them like
// any Lucide icon. The pulse fades the whole <svg>, its strokes together (never stroke by stroke),
// and only where movement is allowed (`motion-ok:`).
import { h, type FunctionalComponent } from 'vue'
import { Check, CloudUpload } from '@lucide/vue'
import type { SyncSign } from './cloud'
import { SIGN_DONE, SIGN_PULSE } from './variants'

const SyncPulse: FunctionalComponent = (_props, { attrs }) =>
  h(CloudUpload, { ...attrs, class: [attrs.class, SIGN_PULSE] })
const SyncDone: FunctionalComponent = (_props, { attrs }) =>
  h(Check, { ...attrs, class: [attrs.class, SIGN_DONE] })

/** The icon of the sign shown. */
export const syncGlyph = (sign: SyncSign) => (sign === 'pushed' ? SyncDone : SyncPulse)
