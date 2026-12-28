// The interface language as a choice (`general.lang`, «Tutti i giochi»): the system's (named in
// the language it resolves to), Italian, English.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu } from '@/emu'
import { LOCALE } from '@/i18n'
import { GLOBAL, readSetting } from '@/lib/settingsModel'
import type { ErrorSink } from '@/i18n/labels'

const LANGUAGE_CHOICES = ['system', 'it', 'en'] as const

export function useLanguageChoice(onError: ErrorSink) {
  const { t } = useI18n()
  const lang = ref('system')
  const options = computed(() =>
    LANGUAGE_CHOICES.map(id => ({
      id,
      text: t(`settings.general.lang.option.${id}`, {
        language: t(`settings.general.lang.option.${LOCALE}`),
      }),
    })),
  )

  /** The language in use by its own name («Italiano»): the one chosen, or the system's. */
  const shown = computed(() => {
    const id = lang.value === 'it' || lang.value === 'en' ? lang.value : LOCALE
    return t(`settings.general.lang.option.${id}`)
  })
  /** The choice as its option says it («Come il sistema (Italiano)»). */
  const chosen = computed(() => options.value.find(o => o.id === lang.value)?.text ?? shown.value)

  /** The value saved (it can throw: the caller reports it). */
  async function load() {
    const v = (await readSetting('general.lang'))?.value
    if (typeof v === 'string') lang.value = v
  }

  async function choose(id: string) {
    lang.value = id
    try {
      await emu.settings.set('general.lang', GLOBAL, id)
    } catch (e) {
      onError(e)
    }
  }

  return { lang, options, shown, chosen, load, choose }
}
