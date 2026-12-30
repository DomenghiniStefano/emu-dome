// Interface theme: `data-theme` on <html> selects the token set in styles.css.
//
// Which theme comes from Rust (src-tauri/src/theme.rs, unit-tested there): `EMUDOME_THEME`
// if set, else the `general.theme` setting, else (for "Come il sistema") the system's
// preference, which the webview knows (`prefers-color-scheme`). Asked again whenever the system
// preference or the setting changes. Without an answer (a failed call) the page keeps the dark
// tokens of :root.
//
// Android's system bars take the same ground (`lib/systemBars.ts`): light icons over the startup
// splash, then the theme's, sent again when it changes (MainActivity starts with light icons).
import { onSettingsChanged } from '@/composables/useSettingsChanged'
import { emu, type Theme } from '@/emu'
import { ignore } from '@/lib/errors'
import { lightBars } from '@/lib/systemBars'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

let current: Theme | undefined
let splash = true
let barsSent = false

function sendBars() {
  const light = lightBars(current, splash)
  if (light === barsSent) return
  barsSent = light
  // A failure leaves the icons as they were: readable on one of the grounds.
  ignore(emu.setLightBars(light), "system bars' icons not changed")
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  current = theme
  sendBars()
}

/** The startup splash has gone: the bars take the theme's ground from now on. */
export function splashGone() {
  splash = false
  sendBars()
}

async function refresh() {
  try {
    apply(await emu.theme(systemDark.matches))
  } catch (e) {
    console.warn('theme unavailable, keeping the dark one', e)
  }
}

/** Applies the theme now and follows the system's and the setting's changes from then on. */
export function startTheme() {
  void refresh()
  systemDark.addEventListener('change', () => void refresh())
  void onSettingsChanged('general.theme', () => void refresh())
}
