<script setup lang="ts">
// The toolbar's right-click menu (#245), a DropdownMenu opened at the pointer: where the bar sits
// (four edges), when it shows (three modes), «Blocca la barra», and «Strumenti sulla barra», a second
// page with one entry per tool that pins or unpins it. A choice of the first page closes the menu;
// the pins and the page change keep it open. Never takes the focus from the game by itself: the
// menu is the interface's while it is open, as the quick menu is (the layer pauses the game).
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Lock,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Wrench,
} from '@lucide/vue'
import { uiZoom } from '@/lib/appearance'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/design-system-legacy/components/dropdown-menu'
import { EDGES, MODES, type Edge, type Mode } from './toolbarGeometry'
import type { ToolId } from './toolbarTools'
import type { ToolView } from './useToolbarTools'

const props = defineProps<{
  /** Where the pointer was (window px), or null while closed. */
  at: { x: number; y: number } | null
  edge: Edge
  mode: Mode
  locked: boolean
  tools: ToolView[]
  pins: readonly ToolId[]
}>()
const emit = defineEmits<{
  close: []
  edge: [Edge]
  mode: [Mode]
  lock: [boolean]
  pin: [id: ToolId, on: boolean]
}>()
const { t } = useI18n()

const open = computed(() => props.at !== null)
const page = ref<'main' | 'tools'>('main')
watch(open, o => {
  if (o) page.value = 'main'
})
const anchor = ref<HTMLElement | null>(null)
/** The invisible point the menu hangs from, in the zoomed page's CSS px. */
const point = computed(() => ({
  left: `${(props.at?.x ?? 0) / uiZoom.value}px`,
  top: `${(props.at?.y ?? 0) / uiZoom.value}px`,
}))

const EDGE_ICON = {
  top: PanelTop,
  bottom: PanelBottom,
  left: PanelLeft,
  right: PanelRight,
} as const
const keep = (e: Event) => e.preventDefault()
</script>

<template>
  <span ref="anchor" class="pointer-events-none invisible fixed size-legacy-4" :style="point" />
  <DropdownMenu :open="open" @update:open="o => o || emit('close')">
    <DropdownMenuContent :anchor="anchor" :aria-label="t('toolbar.menu.label')">
      <template v-if="page === 'main'">
        <p
          class="m-legacy-0 px-legacy-8 pt-legacy-4 pb-legacy-2 text-legacy-caption font-legacy-semibold text-legacy-ink-muted"
        >
          {{ t('toolbar.menu.position') }}
        </p>
        <DropdownMenuItem v-for="e in EDGES" :key="e" @select="emit('edge', e)">
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="EDGE_ICON[e]">
            {{ t(`toolbar.menu.edge.${e}`) }}
            <Check v-if="e === edge" class="ml-auto" :size="14" :stroke-width="1.75" />
          </Button>
        </DropdownMenuItem>
        <p
          class="m-legacy-0 px-legacy-8 pt-legacy-6 pb-legacy-2 text-legacy-caption font-legacy-semibold text-legacy-ink-muted"
        >
          {{ t('toolbar.menu.when') }}
        </p>
        <DropdownMenuItem v-for="m in MODES" :key="m" @select="emit('mode', m)">
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem">
            {{ t(`toolbar.menu.mode.${m}`) }}
            <Check v-if="m === mode" class="ml-auto" :size="14" :stroke-width="1.75" />
          </Button>
        </DropdownMenuItem>
        <p
          class="m-legacy-0 px-legacy-8 pt-legacy-6 pb-legacy-2 text-legacy-caption font-legacy-semibold text-legacy-ink-muted"
        >
          {{ t('toolbar.label') }}
        </p>
        <DropdownMenuItem @select="emit('lock', !locked)">
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="Lock">
            {{ t('toolbar.menu.lock') }}
            <Check v-if="locked" class="ml-auto" :size="14" :stroke-width="1.75" />
          </Button>
        </DropdownMenuItem>
        <DropdownMenuItem
          @select="
            e => {
              keep(e)
              page = 'tools'
            }
          "
        >
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="Wrench">
            {{ t('toolbar.menu.tools') }}
            <ChevronRight class="ml-auto" :size="14" :stroke-width="1.75" />
          </Button>
        </DropdownMenuItem>
      </template>
      <template v-else>
        <DropdownMenuItem
          @select="
            e => {
              keep(e)
              page = 'main'
            }
          "
        >
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="ArrowLeft">
            {{ t('toolbar.menu.tools') }}
          </Button>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-for="tool in tools"
          :key="tool.id"
          @select="
            e => {
              keep(e)
              emit('pin', tool.id, !pins.includes(tool.id))
            }
          "
        >
          <Button :variant="ButtonVariant.Menu" :size="ButtonSize.MenuItem" :icon="tool.icon">
            {{ tool.name }}
            <Check v-if="pins.includes(tool.id)" class="ml-auto" :size="14" :stroke-width="1.75" />
          </Button>
        </DropdownMenuItem>
        <p
          class="m-legacy-0 px-legacy-8 pt-legacy-6 pb-legacy-2 text-legacy-caption text-legacy-ink-muted"
        >
          {{ t('toolbar.menu.toolsHint') }}
        </p>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
