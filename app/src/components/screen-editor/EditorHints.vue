<script setup lang="ts">
// The layout editors' keys (frame r07-c09-editor-degli-schermi-d: a Card at the bottom centre with
// a ButtonBar «Tasti»: Invio Salva, Frecce Sposta, Maiusc + Frecce Ridimensiona, Esc Annulla,
// PagSu PagGiù Scegli lo schermo): the controller's with a controller in use, the keyboard's
// otherwise, none on touch (as the quick menu's hints). The C06 touch controls editor shows the
// same keys, with its own words for what picking and folding do (`pick`, `fold`). With a controller
// a sixth hint (review 20): Select folds and unfolds the panel (`own('select')` in both editors),
// named as the connected controller prints that button (lib/padGlyphs.ts); no frame draws it.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import { Card } from '@/design-system/components/card'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { uiMode } from '@/composables/useUiMode'
import { posName } from '@/lib/controls'
import { inputMode } from '@/lib/inputMode'
import { padGlyph } from '@/lib/padGlyphs'

const props = withDefaults(defineProps<{ pick?: string; fold?: string }>(), {
  pick: '',
  fold: '',
})
const { t } = useI18n()
const said = (does: HintId) =>
  does === 'pick' && props.pick
    ? props.pick
    : does === 'fold' && props.fold
      ? props.fold
      : t(`screenEditor.hint.${does}`)

type HintId = 'pick' | 'move' | 'resize' | 'save' | 'cancel' | 'fold'

/** The Select button as the connected controller prints it («Select», «Visualizza», «−»). */
const select = computed(() => {
  const glyph = padGlyph(uiMode.pad?.family ?? null, 'back')
  return 'key' in glyph ? t(glyph.key) : t('controls.pos.common.back')
})

interface Hint {
  /** Each a key; `together`: pressed together (a KbdRow), else either one. */
  keys: string[]
  together?: boolean
  /** What they do (message key). */
  does: HintId
}

/** The ButtonBar's order: Confirm, the screen's actions, Back, then the navigation. */
const hints = computed<Hint[]>(() =>
  inputMode.value === 'controller'
    ? [
        { keys: [t('controls.button.a')], does: 'save' },
        { keys: [t('screenEditor.key.dpad')], does: 'move' },
        { keys: [t('screenEditor.key.rightStick')], does: 'resize' },
        { keys: [t('controls.button.b')], does: 'cancel' },
        { keys: [select.value], does: 'fold' },
        {
          keys: [posName('generic', 'l1', false), posName('generic', 'r1', false)],
          does: 'pick',
        },
      ]
    : [
        { keys: [t('controls.key.Enter')], does: 'save' },
        { keys: [t('screenEditor.key.arrows')], does: 'move' },
        {
          keys: [t('screenEditor.key.shift'), t('screenEditor.key.arrows')],
          together: true,
          does: 'resize',
        },
        { keys: [t('controls.key.Escape')], does: 'cancel' },
        { keys: [t('screenEditor.key.pageUp'), t('screenEditor.key.pageDown')], does: 'pick' },
      ],
)
</script>

<template>
  <Card v-if="inputMode !== 'touch'">
    <ButtonBar :label="t('tv.hint.keys')" :form="ButtonBarForm.Row">
      <ButtonHint v-for="h in hints" :key="h.does">
        <KbdRow v-if="h.together">
          <Kbd v-for="k in h.keys" :key="k">{{ k }}</Kbd>
        </KbdRow>
        <template v-else>
          <Kbd v-for="k in h.keys" :key="k">{{ k }}</Kbd>
        </template>
        <span>{{ said(h.does) }}</span>
      </ButtonHint>
    </ButtonBar>
  </Card>
</template>
