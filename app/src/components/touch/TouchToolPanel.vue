<script setup lang="ts">
// The C06 editor's open tool, under the tools' Card (frames r07-c06-… «Strumento «Dimensione»
// aperto»: a Card titled «Dimensione: A» with × to close it and the slider with its value): the
// controls to add back, or the picked control's size, opacity or behaviour (tap / hold / turbo,
// buttons only), or the picked game screen's size with «Mantieni le proporzioni» (a screen has no
// other tool). A slider shows its change at once and makes one undo step when let go. The state
// is the editor's (useTouchEditor); this panel only shows it.
import { computed, useId } from 'vue'
import { X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { CustomScreen, TouchBehaviour, TouchControl, TouchControlId } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Card, CardText, CardTitle } from '@/design-system/components/card'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Slider } from '@/design-system/components/slider'
import { Switch } from '@/design-system/components/switch'
import { MIN_SIZE } from '@/components/screen-editor/screenEditor'
import { screenSizePct } from './editorScreens'
import type { ToolPanel } from './useTouchEditor'

const props = defineProps<{
  panel: ToolPanel
  control: TouchControl | undefined
  /** The picked control is a game button (it can be held or repeated). */
  button: boolean
  addable: readonly TouchControlId[]
  sizeMin: number
  sizeMax: number
  opacityMin: number
  opacityMax: number
  /** The picked game screen (none while a control is picked), and the name of the picture it holds. */
  screen?: CustomScreen
  screenName?: string
  /** «Mantieni le proporzioni»: the screen's height follows its width. */
  keep?: boolean
}>()
const emit = defineEmits<{
  add: [TouchControlId]
  size: [number, boolean]
  opacity: [number, boolean]
  behaviour: [TouchBehaviour]
  /** The screen's width, per cent of the window's; `final` when the slider is let go. */
  screenSize: [number, boolean]
  keep: [boolean]
  close: []
}>()
const { t } = useI18n()
const titleId = useId()

const BEHAVIOURS: TouchBehaviour[] = ['tap', 'hold', 'turbo']
/** «Dimensione: A»; the controls to add have the tool's name alone. */
const title = computed(() => {
  const tool = t(`touch.editor.${props.panel}`)
  const name = props.screen
    ? props.screenName
    : props.control
      ? t(`touch.editor.control.${props.control.id}`)
      : undefined
  return props.panel === 'add' || !name ? tool : t('touch.editor.toolOf', { tool, name })
})
/** The screen slider's floor: the smallest width a screen keeps (C09's). */
const SCREEN_MIN = Math.round(MIN_SIZE * 100)
const screenPct = computed(() => (props.screen ? screenSizePct(props.screen) : 0))
const pct = (n: number) => t('touch.editor.percent', { n })
function onBehaviour(v: string) {
  const b = BEHAVIOURS.find(x => x === v)
  if (b) emit('behaviour', b)
}
</script>

<template>
  <Card as="section" :aria-labelledby="titleId">
    <div class="flex items-center justify-between gap-2">
      <CardTitle :id="titleId" as="h2">{{ title }}</CardTitle>
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="X"
        :label="t('touch.editor.closeTool')"
        @click="emit('close')"
      />
    </div>

    <div v-if="panel === 'add'" class="flex flex-wrap gap-2">
      <Button
        v-for="(id, i) in addable"
        :key="id"
        :data-nav-initial="i === 0 ? '' : undefined"
        @click="emit('add', id)"
      >
        {{ t(`touch.editor.control.${id}`) }}
      </Button>
    </div>

    <CardText v-else-if="screen && panel !== 'size'">{{ t('touch.editor.screenOnly') }}</CardText>
    <template v-else-if="screen">
      <Slider
        :model-value="screenPct"
        :min="SCREEN_MIN"
        :max="100"
        :step="1"
        :labelledby="titleId"
        :value-text="pct(screenPct)"
        data-nav-initial
        @update:model-value="v => emit('screenSize', v, false)"
        @commit="v => emit('screenSize', v, true)"
      />
      <Switch :model-value="keep" @update:model-value="v => emit('keep', v)">
        {{ t('screenEditor.keep') }}
      </Switch>
    </template>

    <template v-else-if="control">
      <Slider
        v-if="panel === 'size'"
        :model-value="control.size"
        :min="sizeMin"
        :max="sizeMax"
        :step="5"
        :labelledby="titleId"
        :value-text="pct(control.size)"
        data-nav-initial
        @update:model-value="v => emit('size', v, false)"
        @commit="v => emit('size', v, true)"
      />
      <Slider
        v-else-if="panel === 'opacity'"
        :model-value="control.opacity"
        :min="opacityMin"
        :max="opacityMax"
        :step="5"
        :labelledby="titleId"
        :value-text="pct(control.opacity)"
        data-nav-initial
        @update:model-value="v => emit('opacity', v, false)"
        @commit="v => emit('opacity', v, true)"
      />
      <template v-else-if="panel === 'behaviour'">
        <Segmented
          :label="title"
          :model-value="control.behaviour"
          block
          fit
          data-nav-initial
          @update:model-value="onBehaviour"
        >
          <SegmentedItem v-for="b in BEHAVIOURS" :key="b" :value="b" :disabled="!button">
            {{ t(`touch.editor.behaviours.${b}`) }}
          </SegmentedItem>
        </Segmented>
        <CardText v-if="!button">{{ t('touch.editor.onlyButtons') }}</CardText>
      </template>
    </template>
  </Card>
</template>
