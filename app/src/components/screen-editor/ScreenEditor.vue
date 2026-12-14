<script setup lang="ts">
// C09 «Disposizione degli schermi» (Trello #28, option A of the owner's mockup, 2026-11-21): the
// two screens over the game at their real size, in the whole window. Drag a screen to move it,
// the round handle outside its corner to resize it; the side panel (EditorPanel) has the numbers and the choices
// and folds into a pill (EditorPill) to leave the window free; it fades while a screen is dragged,
// opens on the side away from the selected screen and keeps that side while the user works (#156).
// The keys are in the pill at the bottom (EditorHints).
// Opened from the quick menu's G09 (a game open: every change shows on the game at once, «in
// prova») and from Settings › Schermi di DS e 3DS (no game: the screens are placeholders on the
// theme's flat ground, as in C06; saved to the page's scope).
// Controller: L1 / R1 pick a screen, the d-pad moves it, the right stick resizes it, Select folds
// the panel, A saves, B cancels. Keyboard: PageUp / PageDown or [ ], the arrows, Shift + arrows,
// Enter, Esc. The state and the steps are useScreenEditor's, the geometry screenEditor.ts's.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { ConsoleId, ScreenStatus, SettingsScope } from '@/emu'
import { useImmersive } from '@/composables/useImmersive'
import { useErrorSink } from '@/composables/useToasts'
import { useNavScope } from '@/nav'
import EditorHints from './EditorHints.vue'
import EditorPanel from './EditorPanel.vue'
import EditorPill from './EditorPill.vue'
import ScreenFrame from './ScreenFrame.vue'
import {
  front,
  keepPanelSide,
  other,
  panelSide,
  percent,
  type EditorScreen,
  type PanelExtent,
  type PanelSide,
} from './screenEditor'
import { useScreenEditor } from './useScreenEditor'

const props = defineProps<{
  console: ConsoleId
  /** Settings: the scope it saves to (no game open). Null: the open game, previewed live. */
  scope: SettingsScope | null
  /** The open game's screens (null from Settings). */
  status: ScreenStatus | null
}>()
const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const root = ref<HTMLElement | null>(null)
const editor = useScreenEditor({
  console: props.console,
  scope: props.scope,
  status: props.status,
  onError: useErrorSink(),
  close: () => emit('close'),
})
// From Settings: the whole screen, as a game has it (Android's bars hidden, #131).
useImmersive(props.scope !== null)
const {
  live,
  layout,
  selected,
  current,
  keep,
  snap,
  collapsed,
  dragging,
  target,
  busy,
  canSave,
  swapped,
} = editor
useNavScope(root, {
  back: () => void editor.cancel(),
  tab: dir => editor.pickNext(dir),
  own: editor.own,
  autofocus: true,
  // Outside the game Esc is a scope's own; in game it reaches the menu as «back» already.
  escape: !live,
})

/** The picture a rectangle holds: the other screen's while they are swapped. */
const holds = (id: EditorScreen) => (swapped ? other(id) : id)
const names = computed<Record<EditorScreen, string>>(() => ({
  top: t(`screenEditor.short.${holds('top')}`),
  bottom: t(`screenEditor.short.${holds('bottom')}`),
}))
const screenName = computed(() => t(`screenEditor.screen.${holds(selected.value)}`))
const frontScreen = computed(() => front(layout.value))
/** The panel's side: away from the selected screen when it opens, then kept while the user works
 * (#156): it moves only when the selected screen would be wholly under it, never for a «Parti
 * da» layout. */
const side = ref<PanelSide>('right')
const panelBox = ref<HTMLElement | null>(null)
let placed = false
let presetsSeen = 0
/** The room the panel takes from its corner, fractions of the window (null while folded). */
function panelExtent(): PanelExtent | null {
  const el = panelBox.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  const { innerWidth: w, innerHeight: h } = window
  return { w: (side.value === 'left' ? r.right : w - r.left) / w, h: r.bottom / h }
}
/** The open panel's rectangle in the window, kept current as it grows (the options expand) or
 * moves: the selected screen's handle keeps clear of it. Null while folded. */
const panelRect = ref<{ x: number; y: number; w: number; h: number } | null>(null)
let panelWatch: ResizeObserver | null = null
function measurePanel() {
  const r = panelBox.value?.getBoundingClientRect()
  panelRect.value = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
}
watch(
  panelBox,
  el => {
    panelWatch?.disconnect()
    panelWatch = null
    measurePanel()
    if (el && typeof ResizeObserver !== 'undefined') {
      panelWatch = new ResizeObserver(measurePanel)
      panelWatch.observe(el)
    }
  },
  { flush: 'post' },
)
watch(side, () => void nextTick(measurePanel))
onBeforeUnmount(() => panelWatch?.disconnect())
watch([current, editor.presets], ([s, presets]) => {
  if (!s) return
  if (!placed || presets !== presetsSeen) {
    if (!placed) side.value = panelSide(s)
    placed = true
    presetsSeen = presets
    return
  }
  const extent = panelExtent()
  if (extent) side.value = keepPanelSide(side.value, s, extent)
})
const consoleScope = computed(() =>
  t('settingsUi.scope.console', { console: t(`console.${props.console}`) }),
)
const scopeName = computed(() =>
  props.scope?.level === 'game' ? t('screenEditor.thisGame') : consoleScope.value,
)
const widthText = computed(() =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
    percent(current.value?.w ?? 0),
  ),
)
/** Out of the way while a screen is dragged. */
const fade = computed(() => (dragging.value ? 'pointer-events-none opacity-0' : ''))
</script>

<template>
  <section
    ref="root"
    class="fixed inset-legacy-0 z-legacy-dialog overflow-hidden"
    :class="live ? '' : 'bg-legacy-bg'"
    :aria-label="t('screenEditor.title')"
  >
    <ScreenFrame
      v-for="s in layout.screens"
      :key="s.id"
      :screen="s"
      :label="names[s.id as EditorScreen]"
      :selected="s.id === selected"
      :placeholder="!live"
      :area="editor.area.value"
      :panel="panelRect"
      @press="(e, corner) => editor.pointerDown(e, s.id as EditorScreen, corner)"
      @focus="editor.select(s.id as EditorScreen)"
    />

    <div
      v-if="!collapsed"
      ref="panelBox"
      class="absolute top-legacy-12 transition-opacity duration-legacy-fast"
      :class="[side === 'left' ? 'left-legacy-12' : 'right-legacy-12', fade]"
    >
      <EditorPanel
        v-model:keep="keep"
        v-model:snap="snap"
        v-model:target="target"
        :screen="current"
        :screen-name="screenName"
        :names="names"
        :front="frontScreen"
        :two-screens="layout.screens.length > 1"
        :live="live"
        :console-scope="consoleScope"
        :scope-name="scopeName"
        :busy="busy"
        :can-save="canSave"
        @start="editor.startFrom"
        @field="editor.setField"
        @front="editor.bringToFront"
        @collapse="editor.toggleCollapsed"
        @cancel="editor.cancel"
        @save="editor.save"
      />
    </div>
    <div
      v-else
      class="absolute top-legacy-12 left-1/2 -translate-x-1/2 transition-opacity duration-legacy-fast"
      :class="fade"
    >
      <EditorPill
        :screen-name="screenName"
        :width="widthText"
        :busy="busy"
        :can-save="canSave"
        @expand="editor.toggleCollapsed"
        @save="editor.save"
      />
    </div>

    <!-- Only words: a screen's corner under it stays reachable. -->
    <div
      class="pointer-events-none absolute bottom-legacy-12 left-1/2 -translate-x-1/2 transition-opacity duration-legacy-fast"
      :class="fade"
    >
      <EditorHints />
    </div>
  </section>
</template>
