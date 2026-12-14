import { createApp, type Component } from 'vue'
import App from './App.vue'
import { i18n, startLanguage } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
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

// The Kit pages (the design system's `#kit`, the old one's `#kit-legacy`) exist only in development:
// behind import.meta.env.DEV the production build drops the dynamic imports, and both kit/ folders with them.
const kitPages: Record<string, () => Promise<{ default: Component }>> = import.meta.env.DEV
  ? {
      [DevRoute.Kit]: () => import('@/design-system/kit/KitPage.vue'),
      [DevRoute.KitLegacy]: () => import('@/design-system-legacy/kit/KitPage.vue'),
    }
  : {}
const kitPage = kitPages[window.location.hash]
if (kitPage) {
  void kitPage().then(({ default: KitPage }) => {
    createApp(KitPage).use(i18n).provide(DS_TEXTS, dsTexts).mount('#app')
    hideSplash()
  })
} else {
  const app = createApp(App).use(i18n).provide(DS_TEXTS, dsTexts)
  catchEverything(app)
  app.mount('#app')
}
