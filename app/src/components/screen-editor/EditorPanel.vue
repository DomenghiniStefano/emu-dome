<script setup lang="ts">
// The C09 editor's panel (Ridisegno 20, frames r07-c09-editor-degli-schermi-d / -l / -p): a
// PopoverPanel titled «Disposizione degli schermi» with «Riduci» (Low Small) in its head; the body
// says how to use the editor, then «Parti da» (four Medium buttons), the chosen screen's place and
// size in per cent (four Fields), «Mantieni le proporzioni» and «Aggancia alla griglia» (Switches),
// «Sopra» (which screen is in front, a Segmented), «Si applica a» (a Segmented over a game, else
// where it is saved, as words); the foot «Annulla» (Low) and «Salva» (High). On a computer the
// buttons are Small (frame -d), on the phone the density's own (-l, -p). Its height is the room
// the screen gives it (#175): the head and the foot stay in view, only the body scrolls
// (`stretch`). The state is the editor's (useScreenEditor); this panel only shows it.
import { computed, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronDown, Save } from '@lucide/vue'
import type { CustomScreen, ScreenLayoutId } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Field } from '@/design-system/components/field'
import { Input } from '@/design-system/components/input'
import { GroupLabel, PopoverPanel } from '@/design-system/components/popover'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Switch } from '@/design-system/components/switch'
import { fromPercent, percent, type EditorScreen, type Field as ScreenField } from './screenEditor'
import { PANEL_ATTR, type SaveTarget } from './useScreenEditor'

const props = defineProps<{
  /** The selected screen; none before the layout is read. */
  screen: CustomScreen | undefined
  /** Its full name («Schermo superiore»). */
  screenName: string
  /** The short name of each screen, for «Sopra». */
  names: Record<EditorScreen, string>
  /** The screen in front; null with one screen only (no choice then). */
  front: EditorScreen | null
  twoScreens: boolean
  /** A game is open: «Si applica a» chooses; else `scopeName` says where it goes. */
  live: boolean
  consoleScope: string
  scopeName: string
  busy: boolean
  canSave: boolean
  /** The phone upright: the whole useful width (PopoverPanel `full`). */
  full?: boolean
  /** A computer: Small buttons and the panel `container-sm` wide (frame -d). */
  desk?: boolean
}>()
const emit = defineEmits<{
  start: [ScreenLayoutId]
  field: [ScreenField, number]
  front: [EditorScreen]
  collapse: []
  cancel: []
  save: []
}>()
const keep = defineModel<boolean>('keep', { required: true })
const snap = defineModel<boolean>('snap', { required: true })
const target = defineModel<SaveTarget>('target', { required: true })

const { t, locale } = useI18n()
const startId = useId()
const appliesId = useId()

/** «Parti da»: the layouts Rust composes the screens from. */
const STARTS = [
  'vertical',
  'side',
  'big_small',
  'top_only',
] as const satisfies readonly ScreenLayoutId[]
const FIELDS: ScreenField[] = ['x', 'y', 'w', 'h']
const panelMark = { [PANEL_ATTR]: '' }
const size = computed(() => (props.desk ? ButtonSize.Small : ButtonSize.Medium))

const shown = (v: number) =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(percent(v))

/** A field left: its number, or back to what it was when it is none. */
function onField(field: ScreenField, e: Event, s: CustomScreen) {
  const input = e.target as HTMLInputElement
  const v = fromPercent(input.value)
  if (v === null) input.value = shown(s[field])
  else emit('field', field, v)
}
function onFront(id: string) {
  if (id === 'top' || id === 'bottom') emit('front', id)
}
function onTarget(to: string) {
  if (to === 'console' || to === 'game') target.value = to
}
</script>

<template>
  <PopoverPanel
    v-bind="panelMark"
    :title="t('screenEditor.title')"
    :full
    stretch
    class="pointer-events-auto max-h-full"
    :class="desk ? 'w-sm' : ''"
  >
    <template #action>
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="ChevronDown"
        @click="emit('collapse')"
      >
        {{ t('screenEditor.collapse') }}
      </Button>
    </template>

    <p class="m-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted">
      {{ t('screenEditor.lead') }}
    </p>
    <GroupLabel :id="startId">{{ t('screenEditor.startFrom') }}</GroupLabel>
    <div role="group" :aria-labelledby="startId" class="grid grid-cols-2 gap-2">
      <Button v-for="id in STARTS" :key="id" :size @click="emit('start', id)">
        {{ t(`screenEditor.start.${id}`) }}
      </Button>
    </div>

    <template v-if="screen">
      <GroupLabel>{{ screenName }}</GroupLabel>
      <div class="grid grid-cols-2 gap-2">
        <Field v-for="f in FIELDS" :key="f" v-slot="{ id }" :label="t(`screenEditor.field.${f}`)">
          <Input
            :id
            inputmode="decimal"
            :model-value="shown(screen[f])"
            @change="(e: Event) => onField(f, e, screen!)"
          />
        </Field>
      </div>
      <Switch v-model="keep">{{ t('screenEditor.keep') }}</Switch>
      <Switch v-model="snap">{{ t('screenEditor.snap') }}</Switch>
      <div v-if="twoScreens && front" class="flex items-center justify-between gap-4">
        <span
          aria-hidden="true"
          class="text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink"
          >{{ t('screenEditor.front') }}</span
        >
        <Segmented
          :label="t('screenEditor.front')"
          :model-value="front"
          @update:model-value="onFront"
        >
          <SegmentedItem value="top">{{ names.top }}</SegmentedItem>
          <SegmentedItem value="bottom">{{ names.bottom }}</SegmentedItem>
        </Segmented>
      </div>
    </template>

    <GroupLabel :id="appliesId">{{ t('screenEditor.appliesTo') }}</GroupLabel>
    <Segmented
      v-if="live"
      :label="t('screenEditor.appliesTo')"
      :model-value="target"
      @update:model-value="onTarget"
    >
      <SegmentedItem value="console">{{ consoleScope }}</SegmentedItem>
      <SegmentedItem value="game">{{ t('screenEditor.thisGame') }}</SegmentedItem>
    </Segmented>
    <p v-else class="m-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink">
      {{ scopeName }}
    </p>

    <template #foot>
      <span class="flex-1"></span>
      <Button :emphasis="ButtonEmphasis.Low" :size :disabled="busy" @click="emit('cancel')">
        {{ t('screenEditor.cancel') }}
      </Button>
      <Button
        :emphasis="ButtonEmphasis.High"
        :size
        :icon="Save"
        :busy="busy"
        :disabled="!canSave"
        @click="emit('save')"
      >
        {{ t('screenEditor.save') }}
      </Button>
    </template>
  </PopoverPanel>
</template>
