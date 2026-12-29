<script setup lang="ts">
// «Schermi e immagine» on the computer (a11-010): the page's blocks with the «Anteprima» beside
// them, still while they scroll. The panel is left out in a column too narrow for both, and until
// the values are read; the blocks stay where they are either way.
import { computed } from 'vue'
import { I18nT } from 'vue-i18n'
import { useI18n } from '@/i18n/typed'
import { msg } from '@/lib/settingsModel'
import { Preview } from '@/design-system/components/labelled-block'
import type { ScreensPreviewModel } from './previewModel'

const props = defineProps<{ preview: ScreensPreviewModel | null }>()
const { t } = useI18n()

const words = computed(() => {
  const p = props.preview
  if (!p) return null
  const effect =
    p.effect === 'none' ? t('settingsUi.preview.noEffect') : t(msg.option('fx.fxpick', p.effect))
  const smoothing = t(`settingsUi.preview.smoothing.${p.smoothing}`)
  if (p.compat) {
    const name = t(`qm.picks.${p.pick ?? 'sharp'}`)
    return { name, smoothing, rest: '', alt: t('settingsUi.preview.compat', { name, smoothing }) }
  }
  // A preset names the values; set by hand, the effect does, and is not said twice.
  const name = p.pick
    ? t(`qm.picks.${p.pick}`)
    : p.effect === 'none'
      ? t(msg.option('fx.fxpick', 'none'))
      : effect
  const facts = [
    ...(p.pick ? [effect] : []),
    smoothing,
    ...(p.integer ? [t('settingsUi.preview.integer')] : []),
  ].join(', ')
  const console = t(`consoleShort.${p.example}`)
  const tail = p.game
    ? t('settingsUi.preview.game', { game: p.game })
    : p.twoScreens
      ? t('settingsUi.preview.exampleScreens', { console })
      : t('settingsUi.preview.example', { console })
  const rest = `${facts}. ${tail}`
  return { name, smoothing, rest, alt: `${name} · ${rest}` }
})
</script>

<template>
  <div class="@container">
    <div class="grid items-start gap-5 @preview:grid-cols-preview">
      <div class="flex min-w-0 flex-col gap-(--d-block-gap)"><slot /></div>
      <div v-if="preview && words" class="hidden self-stretch @preview:block">
        <Preview
          :title="t('settingsUi.preview.title')"
          :src="preview.picture"
          :alt="words.alt"
          :class="preview.smoothing === 'soft' && '*:*:[img]:card-media-soft'"
        >
          <I18nT v-if="preview.compat" keypath="settingsUi.preview.compat" scope="global">
            <template #name
              ><b>{{ words.name }}</b></template
            >
            <template #smoothing>{{ words.smoothing }}</template>
          </I18nT>
          <template v-else
            ><b>{{ words.name }}</b> · {{ words.rest }}</template
          >
        </Preview>
      </div>
    </div>
  </div>
</template>
