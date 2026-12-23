<script setup lang="ts">
// «Adatta la copertina»'s keys (Screens r03 L12, `ed-hints--stack` «Tasti»): the controller's with
// a controller in use, the keyboard's otherwise, none on touch (as the C09 editor's hints). In the
// frame's order. L1 / R1 zoom: LT / RT are the level steps, which this step leaves unused.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { posName } from '@/lib/controls'
import { inputMode } from '@/lib/inputMode'

const { t } = useI18n()

interface Hint {
  keys: string[]
  /** What they do (message key under `library.cover.crop.hint`). */
  does: 'move' | 'zoom' | 'mode' | 'use' | 'back'
}

const hints = computed<Hint[]>(() =>
  inputMode.value === 'controller'
    ? [
        { keys: [t('controls.button.a')], does: 'use' },
        { keys: [t('controls.button.x')], does: 'mode' },
        {
          keys: [posName('generic', 'l1', false), posName('generic', 'r1', false)],
          does: 'zoom',
        },
        { keys: [t('controls.button.b')], does: 'back' },
        { keys: [t('screenEditor.key.dpad')], does: 'move' },
      ]
    : [
        { keys: [t('controls.key.Enter')], does: 'use' },
        {
          keys: [t('library.cover.crop.keyZoomOut'), t('library.cover.crop.keyZoomIn')],
          does: 'zoom',
        },
        { keys: [t('controls.key.Escape')], does: 'back' },
        { keys: [t('screenEditor.key.arrows')], does: 'move' },
      ],
)
</script>

<template>
  <ButtonBar
    v-if="inputMode !== 'touch'"
    :form="ButtonBarForm.Stack"
    :label="t('library.cover.crop.hintsLabel')"
  >
    <ButtonHint v-for="h in hints" :key="h.does">
      <KbdRow v-if="h.keys.length > 1"
        ><Kbd v-for="k in h.keys" :key="k">{{ k }}</Kbd></KbdRow
      >
      <Kbd v-else>{{ h.keys[0] }}</Kbd>
      <span>{{ t(`library.cover.crop.hint.${h.does}`) }}</span>
    </ButtonHint>
  </ButtonBar>
</template>
