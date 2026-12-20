<script setup lang="ts">
// C06 «Modifica la disposizione» (Trello #29; Ridisegno 20, frames
// r07-c06-editor-dei-controlli-touch-p / -l): the touch controls and the game screens (#134) over
// the game at their real place, in the whole window, as the C09 screens editor. Tap a control or
// a screen to pick it (the focus ring; a screen also the resize square on its corner), drag it to
// move it (it snaps to the other controls' edges and centres, the window's centre and edges, with
// a thin line along each one it meets, TouchSnapGuides; while a screen moves, lines on the
// window's centre lines it meets), pinch a control or pull the handle at its corner (a screen's
// too) to resize it; the tools' Card at the top (TouchToolbar) has undo / redo, add, size,
// opacity, behaviour, «Togli» and «Altro» (a screen: size and «Mantieni le proporzioni» only),
// the open tool in a second Card under it (TouchToolPanel); «Riduci» folds it into a row
// (TouchEditorFolded) and «Salva» stores the layout on this device for the console and the way
// the phone is held. It fades while something is dragged. A dashed line marks the system's safe
// edges (camera, bars).
// Opened from the quick menu's «Controlli» (the game paused behind it, `live`: the game is placed
// as the layout being edited places it, `placement` and `inset` sent as a pair at each step) and
// from Settings › Controlli touch (no game: the `surface` ground, the screens as placeholders).
// Controller: L1 / R1 pick a screen or a control, the d-pad moves it, the right stick resizes
// it, X steps a control's opacity, Select folds the toolbar, A saves, B closes the open tool
// panel first (size, opacity, behaviour, add; #132), then leaves without saving. Keyboard: PageUp
// / PageDown or [ ], the arrows, Shift + arrows, Ctrl + Z / Ctrl + Y, Enter, Esc. The state and
// the steps are useTouchEditor's, the geometry touchLayout.ts's and editorScreens.ts's.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { ConsoleId, CustomScreen, ScreenId } from '@/emu'
import type { InsetPx } from '@/components/game/inset'
import EditorHints from '@/components/screen-editor/EditorHints.vue'
import ResizeHandle from '@/components/screen-editor/ResizeHandle.vue'
import ScreenFrame from '@/components/screen-editor/ScreenFrame.vue'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useImmersive } from '@/composables/useImmersive'
import { useErrorSink } from '@/composables/useToasts'
import { useNavScope } from '@/nav'
import { centreGuides } from './editorScreens'
import TouchControl from './TouchControl.vue'
import TouchSnapGuides from './TouchSnapGuides.vue'
import TouchEditorFolded from './TouchEditorFolded.vue'
import TouchToolPanel from './TouchToolPanel.vue'
import TouchToolbar from './TouchToolbar.vue'
import { useTouchEditor, type ToolPanel } from './useTouchEditor'

const props = defineProps<{
  console: ConsoleId
  /** A game is open behind (the quick menu); else Settings, over the theme's flat ground. */
  live: boolean
}>()
const emit = defineEmits<{
  close: []
  /** Over a game (`live`): the edges the layout being edited keeps clear of it, as TouchLayer
   * keeps them in game, so the game is placed where it plays (#131); each step sends it again. */
  inset: [InsetPx]
  /** Over a game (`live`): where the layout being edited puts the screens (empty: none of its
   * own), sent before `inset` at each step; `null` once the editor closes. */
  placement: [CustomScreen[] | null]
}>()

const { t } = useI18n()
const root = ref<HTMLElement | null>(null)
/** A phone, upright or on its side: the hint to turn it shows only there. */
const { touchDensity } = useDeviceLayout()
const editor = useTouchEditor({
  console: props.console,
  live: props.live,
  root,
  onError: useErrorSink(),
  close: () => emit('close'),
  phone: () => touchDensity.value,
})
const {
  draft,
  selected,
  current,
  currentScreen,
  collapsed,
  panel,
  gesturing,
  snapLines,
  busy,
  prefs,
  limits,
} = editor
// Over a game: the game itself laid out for the layout being edited (once it is loaded, so the
// game never jumps to the whole window first): the placement, then the inset it is fitted in.
watch(
  [editor.placement, editor.placementInset, editor.loaded],
  ([placement, inset, loaded]) => {
    if (!props.live || !loaded) return
    emit('placement', placement)
    emit('inset', inset)
  },
  { immediate: true },
)
// Closed: the touch layer's placement comes back.
onBeforeUnmount(() => {
  if (props.live) emit('placement', null)
})
// From Settings: the whole screen, as a game has it (Android's bars hidden, #131), so the
// controls and the screens are where they will be in game.
useImmersive(!props.live)
const toolbar = ref<{ $el: HTMLElement } | null>(null)
/** The open tool's ×: as B, the focus back on the tool's button. */
const closePanel = () => back()
/**
 * Back (B, Esc, Android's back): an open tool panel closes first, the focus back on its button
 * in the toolbar (or on «…», when the tool lives in its menu) if it was in the panel; then the
 * editor is left without saving.
 */
function back() {
  if (!panel.value) return editor.discard()
  const bar = toolbar.value?.$el
  const opener =
    bar?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
    bar?.querySelector<HTMLElement>('[aria-expanded]')
  panel.value = null
  void nextTick(() => {
    const active = document.activeElement
    if (!active || active === document.body || !active.isConnected) opener?.focus()
  })
}
useNavScope(root, {
  back,
  tab: dir => editor.pickNext(dir),
  own: editor.own,
  autofocus: true,
  // Outside the game Esc is a scope's own; in game it reaches the menu as «back» already.
  escape: !props.live,
})

/** A frame is the screen it names, swapped or not (#140): its picture is that screen's. */
const screenName = (id: ScreenId) => t(`touch.editor.screen.${id}`)
/** The folded row's name: the picked control or screen, else what to do. */
const pickedName = computed(() =>
  current.value
    ? t(`touch.editor.control.${current.value.id}`)
    : currentScreen.value
      ? screenName(currentScreen.value.id)
      : t('touch.editor.none'),
)
const where = computed(() =>
  t(`touch.editor.where.${editor.orientation.value}`, {
    console: t(`console.${props.console}`),
  }),
)
/** The window's centre lines the screen being dragged meets. */
const guides = computed(() =>
  gesturing.value && currentScreen.value
    ? centreGuides(currentScreen.value, editor.area.value)
    : { across: false, down: false },
)
function togglePanel(p: ToolPanel) {
  panel.value = panel.value === p ? null : p
}
/** On its side the tools' Card is as wide as its row, centred, the open tool 320 wide (frame -l). */
const landscape = computed(() => editor.orientation.value === 'landscape')
/** Out of the way while a control or a screen is dragged or pinched. */
const fade = computed(() => (gesturing.value ? 'pointer-events-none opacity-0' : ''))
</script>

<template>
  <!-- On the body: the shell's main column is its own stacking context (AppShell `isolate`), and
       the editor covers the whole window, the section bar too. -->
  <Teleport to="body">
    <section
      ref="root"
      role="application"
      class="fixed inset-0 z-dialog touch-none overflow-hidden select-none"
      :class="live ? '' : 'bg-surface'"
      :aria-label="t('touch.editor.label', { where })"
      @pointerdown="editor.pointerDown"
    >
      <!-- The system's safe edges (camera, bars): a screen may go past them, the line says where. -->
      <div
        class="pointer-events-none absolute top-(--safe-t) right-(--safe-r) bottom-(--safe-b) left-(--safe-l) border border-dashed border-outline"
        aria-hidden="true"
      ></div>

      <ScreenFrame
        v-for="s in editor.shownScreens.value"
        :key="s.id"
        :screen="s"
        :label="screenName(s.id)"
        :selected="s.id === selected"
        :placeholder="!live"
        :area="editor.area.value"
        @press="(e, corner) => editor.pressScreen(s.id, e, corner)"
        @focus="editor.select(s.id)"
      />

      <TouchControl
        v-for="c in draft.controls"
        :key="c.id"
        :control="c"
        :skin="prefs.skin"
        :opacity="prefs.opacity"
        :interactive="false"
        :selected="c.id === selected"
        tabindex="0"
        :aria-label="t(`touch.editor.control.${c.id}`)"
        :aria-current="c.id === selected ? 'true' : undefined"
        data-ring
        @focus="editor.select(c.id)"
      />

      <!-- Outside the picked control's bottom-right corner: drag it to resize the control. -->
      <ResizeHandle
        v-if="editor.handle.value"
        :x="editor.handle.value.x"
        :y="editor.handle.value.y"
        :corner="editor.handle.value.corner"
        @press="editor.pressHandle"
      />

      <!-- Kept by the owner (no frame draws them): the window's centre lines a dragged screen meets,
         in the editor's mark colour, as TouchSnapGuides. -->
      <div
        v-if="guides.across"
        class="pointer-events-none absolute inset-y-0 left-1/2 border-0 border-l border-solid border-focus-ring"
        aria-hidden="true"
      ></div>
      <div
        v-if="guides.down"
        class="pointer-events-none absolute inset-x-0 top-1/2 border-0 border-t border-solid border-focus-ring"
        aria-hidden="true"
      ></div>

      <!-- Alignment help: a thin line along what the dragged control is snapped to. -->
      <TouchSnapGuides :lines="snapLines" />

      <div
        class="absolute inset-x-4 top-4 z-raised flex flex-col gap-2 transition-opacity duration-fast"
        :class="[fade, landscape ? 'items-center' : '']"
      >
        <template v-if="!collapsed">
          <!-- The turn hint: until the other orientation was shown, its layout is saved with this one. -->
          <TouchToolbar
            ref="toolbar"
            :where
            :turn-hint="
              editor.turnHint.value
                ? t(`touch.editor.turnHint.${editor.turnHint.value}`)
                : undefined
            "
            :can-undo="editor.canUndo.value"
            :can-redo="editor.canRedo.value"
            :picked="!!current || !!currentScreen"
            :screen-picked="!!currentScreen"
            :can-remove="!!current && current.id !== 'menu'"
            :can-add="editor.addable.value.length > 0"
            :panel="panel"
            :busy="busy"
            :can-save="editor.canSave.value"
            @undo="editor.undo"
            @redo="editor.redo"
            @panel="togglePanel"
            @remove="editor.removeSelected"
            @reset="editor.resetLayout"
            @discard="editor.discard"
            @collapse="editor.toggleCollapsed"
            @save="editor.save"
          />
          <TouchToolPanel
            v-if="panel"
            :panel="panel"
            :control="current"
            :button="!!current && editor.isButton(current.id)"
            :addable="editor.addable.value"
            :size-min="current ? editor.minSizeOf(current.id) : limits.sizeMin"
            :size-max="limits.sizeMax"
            :opacity-min="limits.opacityMin"
            :opacity-max="limits.opacityMax"
            :screen="currentScreen"
            :screen-name="currentScreen ? screenName(currentScreen.id) : undefined"
            :keep="editor.keep.value"
            :class="landscape ? 'w-xs' : ''"
            @add="editor.addControl"
            @size="editor.setSize"
            @opacity="editor.setOpacity"
            @behaviour="editor.setBehaviour"
            @screen-size="editor.setScreenSize"
            @keep="editor.setKeep"
            @close="closePanel"
          />
        </template>
        <TouchEditorFolded
          v-else
          :name="pickedName"
          :busy="busy"
          :can-save="editor.canSave.value"
          @expand="editor.toggleCollapsed"
          @save="editor.save"
        />
      </div>

      <!-- Only words: a control under it stays reachable. -->
      <div
        class="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center transition-opacity duration-fast"
        :class="fade"
      >
        <EditorHints :pick="t('touch.editor.hint.pick')" :fold="t('touch.editor.hint.fold')" />
      </div>
    </section>
  </Teleport>
</template>
