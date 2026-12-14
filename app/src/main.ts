import { createApp } from 'vue'
import App from './App.vue'
import { i18n, startLanguage } from '@/i18n'
import { startAppearance } from '@/lib/appearance'
import { startTheme } from '@/lib/theme'
import { DevRoute } from '@/lib/devRoutes'
import { catchEverything } from '@/lib/errors'
import { hideSplash } from '@/lib/splash'
// The interface's fonts (SIL OFL 1.1, THIRD_PARTY.md «Fonts»), before the design system names them.
import '@fontsource-variable/geist'
import '@fontsource/geist-pixel'
import '@/design-system/index.css'
import './styles.css'

startTheme()
startAppearance()
startLanguage()

// The Kit page of the old design system (`#kit-legacy`) exists only in development: behind
// import.meta.env.DEV the production build drops the dynamic import, and src/design-system-legacy/kit/ with it.
if (import.meta.env.DEV && window.location.hash === DevRoute.KitLegacy) {
  void import('@/design-system-legacy/kit/KitPage.vue').then(({ default: KitPage }) => {
    createApp(KitPage).use(i18n).mount('#app')
    hideSplash()
  })
} else {
  const app = createApp(App).use(i18n)
  catchEverything(app)
  app.mount('#app')
}
