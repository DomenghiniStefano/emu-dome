<script setup lang="ts">
// The C06 editor's tools (frames r07-c06-editor-dei-controlli-touch-p / -l): a Card at the top
// with where the layout is for («Nintendo DS, in verticale») and «Riduci» in its head, the hint to
// turn the phone, and the toolbar: undo, redo, add, size, opacity, behaviour as icons alone (#104,
// their words the name and tooltip), «Togli» (danger, icon and words), «Altro» and the main
// action «Salva» at the end. On a narrow phone it never overflows (owner): the tools that do not
// fit go into «Altro» (editorToolbar.ts decides from each button's width, measured on a hidden
// copy of the row); «Altro» always ends with «Ripristina la disposizione predefinita» and «Esci
// senza salvare» after a separator, and says why a screen has fewer tools.
// Ridisegno 2 · 13 (package a07-000, a07-005): × «Esci senza salvare» first in the toolbar, an
// icon alone, always there (it stays in «Altro» too); the row's room leaves its width out.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  Blend,
  ChevronUp,
  Ellipsis,
  Plus,
  Redo2,
  Repeat2,
  RotateCcw,
  Save,
  Scaling,
  Trash2,
  Undo2,
  X,
} from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Card, CardText, CardTitle } from '@/design-system/components/card'
import { FieldNote } from '@/design-system/components/field'
import { Menu, MenuItem, MenuItemTone, MenuSeparator } from '@/design-system/components/menu'
import {
  fitToolbar,
  lockedForScreen,
  MENU_ONLY,
  menuTools,
  toolDisabled,
  TOOLS,
  type RowTool,
  type Tool,
  type ToolbarFit,
} from './editorToolbar'
import type { ToolPanel } from './useTouchEditor'

const props = defineProps<{
  /** Where the layout is for («Nintendo DS, in verticale»): the card's title. */
  where: string
  /** Until the other orientation was shown: the hint to turn the phone. */
  turnHint?: string
  canUndo: boolean
  canRedo: boolean
  /** A control or a screen is picked (size, opacity, behaviour act on it). */
  picked: boolean
  /** The picked element is a game screen: only its size can be changed here. */
  screenPicked: boolean
  /** The picked control can be removed (not the menu). */
  canRemove: boolean
  /** Some of the console's controls are not on screen. */
  canAdd: boolean
  panel: ToolPanel | null
  busy: boolean
  canSave: boolean
}>()
const emit = defineEmits<{
  undo: []
  redo: []
  panel: [ToolPanel]
  remove: []
  reset: []
  discard: []
  collapse: []
  save: []
}>()
const { t, locale } = useI18n()
const titleId = useId()

const PANELS: Partial<Record<Tool, ToolPanel>> = {
  add: 'add',
  size: 'size',
  opacity: 'opacity',
  behaviour: 'behaviour',
}
const ICONS: Record<Tool, Component> = {
  undo: Undo2,
  redo: Redo2,
  add: Plus,
  size: Scaling,
  opacity: Blend,
  behaviour: Repeat2,
  remove: Trash2,
  reset: RotateCcw,
  discard: X,
}

/** editorToolbar.ts decides; «Ripristina» and «Esci» also wait while a save is on its way. */
function disabled(tool: Tool): boolean {
  const waiting = props.busy && (tool === 'reset' || tool === 'discard')
  return waiting || toolDisabled(tool, props)
}
/** The row's tools off only because a screen is picked, tied to the reason under the row. */
const locked = computed(() => lockedForScreen(fit.value.shown, props.screenPicked))
const reasonId = useId()
const describedBy = (tool: RowTool) => (locked.value.includes(tool) ? reasonId : undefined)
/** Why «Aggiungi» is off: nothing was removed. */
const hint = (tool: Tool) => (tool === 'add' ? t('touch.editor.nothingToAdd') : undefined)

function run(tool: Tool) {
  if (disabled(tool)) return
  const panel = PANELS[tool]
  if (panel) return emit('panel', panel)
  switch (tool) {
    case 'undo':
      return emit('undo')
    case 'redo':
      return emit('redo')
    case 'remove':
      return emit('remove')
    case 'reset':
      return emit('reset')
    case 'discard':
      return emit('discard')
    case 'add':
    case 'size':
    case 'opacity':
    case 'behaviour':
      return
  }
}

// ---- What fits: each button measured on the hidden copy, the room from the card's place ----
const card = ref<{ $el: HTMLElement } | null>(null)
const measure = ref<HTMLElement | null>(null)
const fit = ref<ToolbarFit>({ shown: [...TOOLS], more: [] })

function refit() {
  const m = measure.value
  const el = card.value?.$el
  const place = el?.parentElement
  if (!m || !el || !place) return
  const width = (name: string) =>
    m.querySelector<HTMLElement>(`[data-measure="${name}"]`)?.offsetWidth ?? 0
  const style = getComputedStyle(el)
  const frame =
    parseFloat(style.paddingLeft) +
    parseFloat(style.paddingRight) +
    parseFloat(style.borderLeftWidth) +
    parseFloat(style.borderRightWidth)
  const tools = Object.fromEntries(TOOLS.map(tool => [tool, width(tool)])) as Record<
    RowTool,
    number
  >
  const gap = parseFloat(getComputedStyle(m).columnGap) || 0
  // The × always leads the row: its room is not the tools'.
  fit.value = fitToolbar(place.clientWidth - frame - width('close') - gap, {
    tools,
    more: width('more'),
    save: width('save'),
    gap,
  })
}

let observer: ResizeObserver | null = null
onMounted(() => {
  void nextTick(refit)
  observer = new ResizeObserver(refit)
  const place = card.value?.$el.parentElement
  if (place) observer.observe(place)
})
onBeforeUnmount(() => observer?.disconnect())
watch(locale, () => void nextTick(refit))

/** «Altro»'s items above its separator: the layout's in fixed places, then the picked element's. */
const menu = computed(() => menuTools(fit.value.more, props))
const moreOpen = ref(false)
const label = (tool: Tool) => t(`touch.editor.${tool}`)
</script>

<template>
  <Card ref="card" as="section" class="relative" :aria-labelledby="titleId">
    <div class="flex items-center justify-between gap-2">
      <CardTitle :id="titleId" as="h2">{{ where }}</CardTitle>
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="ChevronUp"
        @click="emit('collapse')"
      >
        {{ t('touch.editor.collapse') }}
      </Button>
    </div>
    <CardText v-if="turnHint">{{ turnHint }}</CardText>
    <div role="toolbar" :aria-label="t('touch.editor.tools')" class="flex gap-2">
      <Button
        :emphasis="ButtonEmphasis.Low"
        :icon="ICONS.discard"
        :label="label('discard')"
        :disabled="disabled('discard')"
        @click="run('discard')"
      />
      <template v-for="tool in fit.shown" :key="tool">
        <Button
          v-if="tool === 'remove'"
          :emphasis="ButtonEmphasis.Low"
          :tone="ButtonTone.Danger"
          :icon="ICONS[tool]"
          :disabled="disabled(tool)"
          :aria-describedby="describedBy(tool)"
          @click="run(tool)"
        >
          {{ label(tool) }}
        </Button>
        <Button
          v-else
          :emphasis="ButtonEmphasis.Low"
          :icon="ICONS[tool]"
          :label="label(tool)"
          :aria-pressed="PANELS[tool] ? panel === PANELS[tool] : undefined"
          :disabled="disabled(tool)"
          :aria-describedby="describedBy(tool)"
          @click="run(tool)"
        />
      </template>
      <Menu
        v-model:open="moreOpen"
        :label="t('touch.editor.moreLabel')"
        :title="t('touch.editor.more')"
        :meta="where"
        :note="screenPicked ? t('touch.editor.screenOnly') : undefined"
      >
        <template #trigger>
          <!-- no-action: the Menu's trigger, which opens it -->
          <Button :emphasis="ButtonEmphasis.Low" :icon="Ellipsis" :label="t('touch.editor.more')" />
        </template>
        <MenuItem
          v-for="tool in menu"
          :key="tool"
          :icon="ICONS[tool]"
          :tone="tool === 'remove' ? MenuItemTone.Danger : MenuItemTone.Neutral"
          :disabled="disabled(tool)"
          :hint="hint(tool)"
          @select="run(tool)"
        >
          {{ label(tool) }}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          v-for="tool in MENU_ONLY"
          :key="tool"
          :icon="ICONS[tool]"
          :tone="MenuItemTone.Danger"
          :disabled="disabled(tool)"
          @select="run(tool)"
        >
          {{ label(tool) }}
        </MenuItem>
      </Menu>
      <span class="flex-1"></span>
      <Button
        :emphasis="ButtonEmphasis.High"
        :icon="Save"
        :busy="busy"
        :disabled="!canSave"
        @click="emit('save')"
      >
        {{ t('touch.editor.save') }}
      </Button>
    </div>
    <!-- Review 20: a picked screen's row tools say why they are off right under them, as the
         Kit's `ed-unavail` (the reason after the controls, tied by `aria-describedby`); «Altro»
         keeps its note for the tools it holds. -->
    <FieldNote v-if="locked.length > 0" :id="reasonId">{{
      t('touch.editor.screenOnly')
    }}</FieldNote>

    <!-- The copy every button is measured on: never seen, never reached, and in a box of no
         size, so it never widens what scrolls around it. -->
    <div class="invisible pointer-events-none absolute top-0 left-0 size-0 overflow-hidden">
      <div ref="measure" class="flex gap-2" aria-hidden="true" inert>
        <!-- no-action: measured copy -->
        <Button
          data-measure="close"
          :emphasis="ButtonEmphasis.Low"
          :icon="ICONS.discard"
          :label="label('discard')"
          tabindex="-1"
        />
        <template v-for="tool in TOOLS" :key="tool">
          <!-- no-action: measured copy -->
          <Button
            v-if="tool === 'remove'"
            data-measure="remove"
            :emphasis="ButtonEmphasis.Low"
            :icon="ICONS[tool]"
            tabindex="-1"
          >
            {{ label(tool) }}
          </Button>
          <!-- no-action: measured copy -->
          <Button
            v-else
            :data-measure="tool"
            :emphasis="ButtonEmphasis.Low"
            :icon="ICONS[tool]"
            :label="label(tool)"
            tabindex="-1"
          />
        </template>
        <!-- no-action: measured copy -->
        <Button
          data-measure="more"
          :emphasis="ButtonEmphasis.Low"
          :icon="Ellipsis"
          :label="t('touch.editor.more')"
          tabindex="-1"
        />
        <!-- no-action: measured copy -->
        <Button data-measure="save" :emphasis="ButtonEmphasis.High" :icon="Save" tabindex="-1">
          {{ t('touch.editor.save') }}
        </Button>
      </div>
    </div>
  </Card>
</template>
