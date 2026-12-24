// The settings the interface reads and no Rust code does (Rust's are the typed keys of
// `settings/keys.rs` and the core options of `settings/core_values`). A catalogue entry that is
// wired must be read by one of the three: `settings::tests::every_wired_setting_has_a_reader`
// (Rust) reads this list as text, `settingReaders.test.ts` checks each key is still named by
// some interface file. Keep it a plain list of quoted keys.
import type { SettingKey } from '@/emu'

export const INTERFACE_READS = [
  'video.surround',
  'video.surroundSet',
  'video.surroundDim',
  'video.surroundAnim',
  'video.fps',
  'saves.slots',
  'saves.undo',
  'pad.keytable',
  'pad.ktplace',
  'pad.inputdisp',
  'pad.idplace',
  'pad.toolbar',
  'pad.tbedge',
  'pad.tblock',
  'pad.tbtools',
  'touch.tskin',
  'touch.topac',
  'touch.tvib',
  'touch.thapt',
  'touch.thide',
  'touch.tpad',
  'touch.tlost',
  'general.accent',
  'general.ui',
  'general.uiscale',
  'general.lang',
  'general.confirmdel',
  'general.streamer',
  'library.sort',
  'library.view',
  'a11y.textsize',
  'a11y.motion',
  'a11y.transp',
  'a11y.cblind',
] as const satisfies readonly SettingKey[]
