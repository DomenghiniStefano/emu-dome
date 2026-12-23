<script setup lang="ts">
// «Adatta la copertina» (Trello #85; Screens r03 L12): the image in the library's 4:5 frame as the
// cover will be, by default whole with the spare space filled by the same image enlarged, blurred
// and dimmed; «Intera / Riempi», the zoom, and the image moved by dragging it. No title on the
// cover. Its own Dialog (fit on the desktop, the sheet on the phone): «Indietro» and «Usa questa
// copertina». For a screenshot and for the user's own image, from CoverPicker or alone
// (CoverCropDialog, the game's screenshot toast). The state and the keys are useCoverCrop's, the
// geometry coverCrop.ts's; Rust makes the 720 × 900 cover from the view.
// Controller: the crop's steps inside the dialog's nav scope (CropNav): the d-pad moves the image, L1 / R1
// zoom, X switches the mode, A uses the cover (on a button, presses it); B, Esc, the × and
// «Indietro» go back (`back`). A press on the scrim does nothing (the Dialog's `overGame`: no
// Esc of Reka's either, so Esc is this scope's), so a stray tap never throws the framing away.
// While the cover is being made every way back waits: the Dialog stays until the cover is made
// (`done`) or says why it could not be (its note).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check, ChevronLeft } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, DialogSize } from '@/design-system/components/dialog'
import { Field, FieldNote, NoteTone } from '@/design-system/components/field'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Slider } from '@/design-system/components/slider'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import type { GameId } from '@/emu'
import { useNavScope } from '@/nav'
import CropHints from './CropHints.vue'
import { CropNav } from './cropNav'
import { CropMode, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, zoomPercent } from './coverCrop'
import { useCoverCrop, type CropSource } from './useCoverCrop'

const props = defineProps<{ game: GameId; source: CropSource }>()
const emit = defineEmits<{ back: []; done: [] }>()

const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
const root = ref<HTMLElement | null>(null)
const frame = ref<HTMLElement | null>(null)
const crop = useCoverCrop(
  { game: props.game, source: props.source, done: () => emit('done') },
  frame,
)
const { place, mode, zoom, busy, error } = crop
/** Back to where it was opened from, unless the cover is being made. */
function back() {
  if (!busy.value) emit('back')
}
// The crop's own steps go through CropNav, inside the Dialog's scope.
useNavScope(root, { back, escape: true })

/** Open until it goes back or the cover is made: every safe exit of the Dialog goes back. */
const open = computed({
  get: () => true,
  set: (v: boolean) => v || back(),
})
const actions = computed(() => [
  {
    label: t('library.cover.back'),
    icon: ChevronLeft,
    emphasis: ButtonEmphasis.Low,
    disabled: busy.value,
    run: back,
  },
  {
    label: t('library.cover.use'),
    icon: Check,
    emphasis: ButtonEmphasis.High,
    disabled: !place.value,
    busy: busy.value,
    run: () => void crop.use(),
  },
])

const modeModel = computed({
  get: () => mode.value,
  set: (v: string) => crop.setMode(v === CropMode.Fill ? CropMode.Fill : CropMode.Whole),
})
const zoomModel = computed({
  get: () => zoom.value,
  set: (v: number) => crop.setZoom(v),
})
const zoomText = computed(() =>
  t('library.cover.crop.zoomValue', { value: zoomPercent(zoom.value) }),
)
/** Where the image sits in the frame (coverCrop.ts `placement`). */
const imageStyle = computed(() =>
  place.value
    ? {
        left: `${place.value.left}%`,
        top: `${place.value.top}%`,
        width: `${place.value.width}%`,
        height: `${place.value.height}%`,
      }
    : undefined,
)
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('library.cover.crop.title')"
    :size="touchDensity ? DialogSize.Normal : DialogSize.Fit"
    :actions="actions"
    :note="error ?? undefined"
    :note-tone="NoteTone.Error"
    over-game
  >
    <div ref="root" class="grid grid-cols-(--d-crop-cols) items-stretch gap-4 touch:items-start">
      <CropNav :root :own="crop.own" />
      <!-- self-start: stretched, the frame would take the controls' height over its 4:5 ratio. -->
      <!-- The cover as it will be: the backdrop (the image filling the frame, blurred, under the
           game's scrim), then the image where the view puts it. -->
      <div
        ref="frame"
        tabindex="0"
        role="img"
        :aria-label="t('library.cover.crop.frame')"
        data-nav-initial
        class="relative aspect-4/5 w-full self-start cursor-grab touch-none overflow-hidden rounded-sm bg-letterbox select-none active:cursor-grabbing"
        @pointerdown="crop.pointerDown"
        @pointermove="crop.pointerMove"
        @pointerup="crop.pointerUp"
        @pointercancel="crop.pointerUp"
        @wheel="crop.wheel"
      >
        <img
          class="pointer-events-none absolute inset-0 size-full object-cover blur-dim"
          :src="source.url"
          alt=""
          draggable="false"
        />
        <span class="pointer-events-none absolute inset-0 bg-scrim-game" aria-hidden="true"></span>
        <img
          v-show="place"
          class="pointer-events-none absolute max-w-none"
          :style="imageStyle"
          :src="source.url"
          alt=""
          draggable="false"
          @load="crop.loaded"
        />
      </div>
      <div class="flex min-w-0 flex-col items-stretch gap-3">
        <div class="flex">
          <Segmented v-model="modeModel" :label="t('library.cover.crop.mode')">
            <SegmentedItem :value="CropMode.Whole">{{
              t('library.cover.crop.whole')
            }}</SegmentedItem>
            <SegmentedItem :value="CropMode.Fill">{{ t('library.cover.crop.fill') }}</SegmentedItem>
          </Segmented>
        </div>
        <!-- On the phone the help sits under the mode and the zoom takes the width below. -->
        <FieldNote v-if="touchDensity">{{ t('library.cover.crop.drag') }}</FieldNote>
        <Field
          v-else
          v-slot="{ labelId }"
          :label="t('library.cover.crop.zoom')"
          :help="t('library.cover.crop.drag')"
        >
          <Slider
            v-model="zoomModel"
            :min="ZOOM_MIN"
            :max="ZOOM_MAX"
            :step="ZOOM_STEP"
            :labelledby="labelId"
            :value-text="zoomText"
          />
        </Field>
        <!-- The keys sit at the column's foot, level with the cover's bottom edge; none on the
             phone (the frame's). -->
        <CropHints v-if="!touchDensity" class="mt-auto" />
      </div>
      <Field
        v-if="touchDensity"
        v-slot="{ labelId }"
        :label="t('library.cover.crop.zoom')"
        class="col-span-full"
      >
        <Slider
          v-model="zoomModel"
          :min="ZOOM_MIN"
          :max="ZOOM_MAX"
          :step="ZOOM_STEP"
          :labelledby="labelId"
          :value-text="zoomText"
        />
      </Field>
    </div>
  </Dialog>
</template>
