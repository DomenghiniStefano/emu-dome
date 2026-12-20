<script setup lang="ts">
// C09 «Disposizione degli schermi» (Trello #28; Ridisegno 20, frames
// r07-c09-editor-degli-schermi-d / -l / -p): the two screens over the game at their real size, in
// the whole window. Drag a screen to move it, the handle at its corner to resize it; the panel
// (EditorPanel, a PopoverPanel: `container-sm` 12 from the corner on a computer, 320 from top to
// bottom 12 on a phone on its side, the whole width 16 from the edges upright) has the numbers
// and the choices and folds into a row (EditorFolded) to leave the window free; it fades while a
// screen is dragged, opens on the side away from the selected screen and keeps that side while
// the user works (#156). The keys are in a Card at the bottom (EditorHints).
// Opened from the quick menu's G09 (a game open: every change shows on the game at once, «in
// prova») and from Settings › Schermi di DS e 3DS (no game: the screens are placeholders on the
// `surface` ground, on a computer with the snapping grid drawn while it is on; saved to the
// page's scope).
// Controller: L1 / R1 pick a screen, the d-pad moves it, the right stick resizes it, Select folds
// the panel, A saves, B cancels. Keyboard: PageUp / PageDown or [ ], the arrows, Shift + arrows,
// Enter, Esc. The state and the steps are useScreenEditor's, the geometry screenEditor.ts's.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { ConsoleId, ScreenStatus, SettingsScope } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useImmersive } from '@/composables/useImmersive'
import { useErrorSink } from '@/composables/useToasts'
import { useNavScope } from '@/nav'
import EditorFolded from './EditorFolded.vue'
import EditorHints from './EditorHints.vue'
import EditorPanel from './EditorPanel.vue'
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
/** Followed while the editor is open (a phone turned, a window resized): the panel's form. */
const { touchDensity, phone } = useDeviceLayout()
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
/** The panel itself, inside its box (which runs down the window's side). */
const panelEl = () => panelBox.value?.firstElementChild ?? null
/** The room the panel takes from its corner, fractions of the window (null while folded). */
function panelExtent(): PanelExtent | null {
  const el = panelEl()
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
  const r = panelEl()?.getBoundingClientRect()
  panelRect.value = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
}
watch(
  panelBox,
  () => {
    panelWatch?.disconnect()
    panelWatch = null
    measurePanel()
    const el = panelEl()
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
const label = computed(() => t('screenEditor.label', { console: t(`console.${props.console}`) }))
/** The chosen screen's width for the folded row, as the panel's fields write it. */
const widthText = computed(() =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
    percent(current.value?.w ?? 0),
  ),
)
/** Where the panel stands: the phone upright the whole width at the top, else down one side (in
 * TV clear of the keys bar at the foot, as the quick menu's side panel). */
const panelPlace = computed(() =>
  phone.value
    ? 'inset-4'
    : [
        'top-3 bottom-3 tv:bottom-qm-side-tv',
        side.value === 'left' ? 'left-3 items-start' : 'right-3 items-end',
      ],
)
/** Out of the way while a screen is dragged. */
const fade = computed(() => (dragging.value ? 'pointer-events-none opacity-0' : ''))
</script>

<template>
  <!-- On the body: the shell's main column is its own stacking context (AppShell `isolate`), and
       the editor covers the whole window, the section bar too. -->
  <Teleport to="body">
    <section
      ref="root"
      role="application"
      class="fixed inset-0 z-dialog overflow-hidden"
      :class="live ? '' : !touchDensity && snap ? 'bg-editor-grid' : 'bg-surface'"
      :aria-label="label"
    >
      <ScreenFrame
        v-for="s in layout.screens"
        :key="s.id"
        :screen="s"
        :label="names[s.id as EditorScreen]"
        :selected="s.id === selected"
        :placeholder="!live"
        badge-top
        :area="editor.area.value"
        :panel="panelRect"
        @press="(e, corner) => editor.pointerDown(e, s.id as EditorScreen, corner)"
        @focus="editor.select(s.id as EditorScreen)"
      />

      <div
        v-if="!collapsed"
        ref="panelBox"
        class="pointer-events-none absolute z-raised flex flex-col transition-opacity duration-fast"
        :class="[panelPlace, fade]"
      >
        <EditorPanel
          :full="phone"
          :desk="!touchDensity"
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
        class="pointer-events-none absolute inset-x-4 top-4 z-raised flex justify-center transition-opacity duration-fast *:pointer-events-auto touch:flex-col"
        :class="fade"
      >
        <EditorFolded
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
        class="pointer-events-none absolute inset-x-4 bottom-4 z-raised flex justify-center transition-opacity duration-fast"
        :class="fade"
      >
        <EditorHints />
      </div>
    </section>
  </Teleport>
</template>
