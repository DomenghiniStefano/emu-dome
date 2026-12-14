<script setup lang="ts">
// The C09 editor's side panel (thick legacy-glass, the owner's mockup, option A): where to start from,
// the selected screen's place and size in per cent, keeping the proportions, the grid, which
// screen is in front, where the layout is saved, Annulla / Salva («Annulla», the quiet way out,
// stays words, #104). «Riduci» (Select) folds it into
// the pill at the top. The state is the editor's (useScreenEditor); this panel only shows it.
// Its height is the window's room under its corner (#175): the header and the Annulla / Salva
// footer stay in view, only the sections between them scroll (the popover's #106 parts).
import { useI18n } from '@/i18n/typed'
import { ChevronDown, Save } from '@lucide/vue'
import type { CustomScreen, ScreenLayoutId } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { POPOVER_PANEL_BODY, POPOVER_PANEL_FOOTER } from '@/design-system-legacy/components/popover'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import { Kbd, KbdSize } from '@/design-system-legacy/components/kbd'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'
import { Segmented, SegmentedItem } from '@/design-system-legacy/components/segmented'
import { Switch } from '@/design-system-legacy/components/switch'
import { cn } from '@/design-system-legacy/lib/cn'
import { posName } from '@/lib/controls'
import { inputMode } from '@/lib/inputMode'
import { fromPercent, percent, type EditorScreen, type Field } from './screenEditor'
import { PANEL_ATTR, type SaveTarget } from './useScreenEditor'

defineProps<{
  /** The selected screen; none before the layout is read. */
  screen: CustomScreen | undefined
  /** Its full name («Schermo superiore»). */
  screenName: string
  /** The short name of each screen, for «In primo piano». */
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
}>()
const emit = defineEmits<{
  start: [ScreenLayoutId]
  field: [Field, number]
  front: [EditorScreen]
  collapse: []
  cancel: []
  save: []
}>()
const keep = defineModel<boolean>('keep', { required: true })
const snap = defineModel<boolean>('snap', { required: true })
const target = defineModel<SaveTarget>('target', { required: true })

const { t, locale } = useI18n()

/** «Parti da»: the layouts Rust composes the screens from. */
const STARTS = [
  'vertical',
  'side',
  'big_small',
  'top_only',
] as const satisfies readonly ScreenLayoutId[]
const FIELDS: Field[] = ['x', 'y', 'w', 'h']
const panelMark = { [PANEL_ATTR]: '' }

const shown = (v: number) =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(percent(v))

/** A field left: its number, or back to what it was when it is none. */
function onField(field: Field, e: Event, s: CustomScreen) {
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
  <div
    v-bind="panelMark"
    class="flex max-h-[calc(100vh-var(--spacing-legacy-12)-var(--spacing-legacy-window-margin))] w-legacy-editor-panel flex-col gap-legacy-12 p-legacy-card-pad legacy-glass-thick"
  >
    <div class="flex flex-none items-start gap-legacy-8">
      <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-4">
        <Heading as="h2" :variant="HeadingVariant.PageTitle">{{ t('screenEditor.title') }}</Heading>
        <span class="text-legacy-caption text-legacy-ink-muted">{{ t('screenEditor.lead') }}</span>
      </div>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Small"
        :icon="ChevronDown"
        @click="emit('collapse')"
      >
        {{ t('screenEditor.collapse') }}
        <Kbd v-if="inputMode === 'controller'" :size="KbdSize.Small">
          {{ posName('generic', 'back', false) }}
        </Kbd>
      </Button>
    </div>

    <div data-slot="editor-body" :class="cn(POPOVER_PANEL_BODY, 'gap-legacy-12')">
      <LabelledBlock :title="t('screenEditor.startFrom')" title-as="h3">
        <div class="grid grid-cols-2 gap-legacy-8">
          <Button
            v-for="id in STARTS"
            :key="id"
            :variant="ButtonVariant.Soft"
            class="min-w-legacy-0"
            @click="emit('start', id)"
          >
            <span class="truncate">{{ t(`screenEditor.start.${id}`) }}</span>
          </Button>
        </div>
      </LabelledBlock>

      <LabelledBlock v-if="screen" :title="screenName" title-as="h3">
        <div class="grid grid-cols-2 gap-legacy-8">
          <label v-for="f in FIELDS" :key="f" class="flex min-w-legacy-0 flex-col gap-legacy-4">
            <span class="text-legacy-caption text-legacy-ink-muted">{{
              t(`screenEditor.field.${f}`)
            }}</span>
            <Input
              :variant="InputVariant.Block"
              class="min-w-legacy-0"
              inputmode="decimal"
              :model-value="shown(screen[f])"
              @change="(e: Event) => onField(f, e, screen!)"
            />
          </label>
        </div>
        <label class="flex items-center justify-between gap-legacy-12">
          <span>{{ t('screenEditor.keep') }}</span>
          <Switch v-model="keep" />
        </label>
        <label class="flex items-center justify-between gap-legacy-12">
          <span>{{ t('screenEditor.snap') }}</span>
          <Switch v-model="snap" />
        </label>
        <div v-if="twoScreens && front" class="flex items-center justify-between gap-legacy-12">
          <span>{{ t('screenEditor.front') }}</span>
          <Segmented :model-value="front" @update:model-value="onFront">
            <SegmentedItem value="top">{{ names.top }}</SegmentedItem>
            <SegmentedItem value="bottom">{{ names.bottom }}</SegmentedItem>
          </Segmented>
        </div>
      </LabelledBlock>

      <LabelledBlock :title="t('screenEditor.appliesTo')" title-as="h3">
        <Segmented v-if="live" :model-value="target" @update:model-value="onTarget">
          <SegmentedItem value="console">{{ consoleScope }}</SegmentedItem>
          <SegmentedItem value="game">{{ t('screenEditor.thisGame') }}</SegmentedItem>
        </Segmented>
        <span v-else>{{ scopeName }}</span>
      </LabelledBlock>
    </div>

    <div
      data-slot="editor-footer"
      :class="cn(POPOVER_PANEL_FOOTER, 'flex-row justify-end gap-legacy-8')"
    >
      <Button :variant="ButtonVariant.Ghost" :disabled="busy" @click="emit('cancel')">
        {{ t('screenEditor.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.Primary"
        :icon="Save"
        :disabled="busy || !canSave"
        @click="emit('save')"
      >
        {{ t('screenEditor.save') }}
      </Button>
    </div>
  </div>
</template>
