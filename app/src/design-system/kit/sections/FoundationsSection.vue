<script setup lang="ts">
// The Kit's foundations as the code has them (FOUNDATIONS.md of the Kit, compared table by table):
// every colour in the three themes side by side with its value as the browser computes it, the
// accents' roles in the five accents, then type, spacing, sizes, radii, elevation, opacity,
// movement and stacking in the density chosen at the top. The token names are read from the token
// files themselves, so a token added there shows here with no edit.
import { nextTick, onMounted, ref, watch } from 'vue'
import { Check, RotateCcw } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import colors from '@/design-system/tokens/colors.css?raw'
import typography from '@/design-system/tokens/typography.css?raw'
import spacing from '@/design-system/tokens/spacing.css?raw'
import radius from '@/design-system/tokens/radius.css?raw'
import shadow from '@/design-system/tokens/shadow.css?raw'
import opacity from '@/design-system/tokens/opacity.css?raw'
import motion from '@/design-system/tokens/motion.css?raw'
import layers from '@/design-system/tokens/layers.css?raw'
import border from '@/design-system/tokens/border.css?raw'
import { ThemeNamespace, themeKeys } from '@/design-system/lib/themeKeys'
import { ACCENT_IDS } from '@/design-system/lib/accent'
import { KitDensity, KitTheme, useKit } from '@/design-system/kit/kitState'
import { declared, toHex } from '@/design-system/kit/swatch'

const kit = useKit()
const THEMES = Object.values(KitTheme)
const COLOURS = themeKeys(colors, ThemeNamespace.Color)
const ACCENT_ROLES = COLOURS.filter(c => /accent|selected/.test(c))
const ROLES = themeKeys(typography, ThemeNamespace.Text).filter(r => !/-(touch|tv)$/.test(r))
const SPACING = themeKeys(spacing, ThemeNamespace.Spacing).filter(k => /^[\d.]+$/.test(k))
const SIZES = declared(spacing, 'size')
const LAYOUT = declared(spacing, 'layout')
const RADII = themeKeys(radius, ThemeNamespace.Radius)
const SHADOWS = declared(shadow, 'shadow')
const BLURS = declared(shadow, 'blur')
const OPACITIES = [...declared(opacity, 'opacity'), 'haze-opacity']
const MOTION = [
  ...declared(motion, 'duration'),
  ...declared(motion, 'dur'),
  'stagger',
  ...declared(motion, 'ease'),
  ...declared(motion, 'rise'),
  ...declared(motion, 'scale'),
]
// Ridisegno 2 · 01: the package's enter and exit classes (styles/motion.css), each replayed by its
// button: the sample is mounted again (its key), so the animation starts over. The two transitions
// (a dragged sheet settling, the game beside the quick menu) move the sample and back instead.
const ANIMATIONS = [
  'ed-enter-sheet',
  'ed-exit-sheet',
  'ed-enter-scrim',
  'ed-exit-scrim',
  'ed-enter-drawer',
  'ed-exit-drawer',
  'ed-enter-dialog',
  'ed-exit-dialog',
  'ed-enter-snackbar',
  'ed-exit-snackbar',
  'ed-enter-page',
  'ed-enter-page-back',
  'ed-slot-move',
  'ed-enter-search',
  'ed-enter-search__back',
  'ed-exit-search',
  // A class through a variant (the sample is its box's first child, so `first:` always holds): its
  // reduced fade must follow it, as `touch:ed-enter-sheet` in a component.
  'first:ed-enter-dialog',
]
const STAGGERS = ['ed-stagger', 'ed-enter-search__results ed-stagger']
const TRANSITIONS = ['ed-sheet-settle', 'ed-qm-game']
const STAGGER_ROWS = 7
const runs = ref<Record<string, number>>({})
const replay = (name: string) => {
  runs.value = { ...runs.value, [name]: (runs.value[name] ?? 0) + 1 }
}
// A transition's sample: moved away, or back (`is-leaving` while the game re-centres back).
const moved = ref<Record<string, boolean>>({})
const toggle = (name: string) => {
  moved.value = { ...moved.value, [name]: !moved.value[name] }
}
const shift = (name: string) =>
  moved.value[name]
    ? { transform: name === 'ed-qm-game' ? 'translateX(-24px)' : 'translateY(24px)' }
    : { transform: 'none' }
const LAYERS = declared(layers, 'z')
const EDGES = [...declared(border, 'border'), ...declared(border, 'ring')]
const PIXEL_CELLS = ['52.63px', '78.95px', '105.26px']

// A density's own step of a role or a size: `body`, `body-touch`, `body-tv`.
const own = (name: string) => (kit.density === KitDensity.Desktop ? name : `${name}-${kit.density}`)
const typeStyle = (role: string) => ({
  fontSize: `var(--text-${own(role)})`,
  lineHeight: `var(--text-${own(role)}--line-height)`,
  fontWeight: `var(--text-${own(role)}--font-weight)`,
  letterSpacing: `var(--text-${own(role)}--letter-spacing, 0)`,
})

// Values as the browser computes them, read again whenever the theme, accent or density changes.
const page = ref<HTMLElement | null>(null)
const values = ref<Record<string, string>>({})
function colourIn(el: HTMLElement, name: string): string {
  el.style.backgroundColor = `var(--${name})`
  return toHex(getComputedStyle(el).backgroundColor)
}
async function measure() {
  await nextTick()
  const v: Record<string, string> = {}
  const probe = (id: string) => page.value?.querySelector<HTMLElement>(`[data-probe='${id}']`)
  for (const [ids, names] of [
    [THEMES, COLOURS],
    [ACCENT_IDS, ACCENT_ROLES],
  ] as const)
    for (const id of ids) {
      const el = probe(id)
      if (el) for (const c of names) v[`${id}:${c}`] = colourIn(el, c)
    }
  const style = page.value ? getComputedStyle(page.value) : null
  for (const name of [
    ...SIZES,
    ...LAYOUT,
    ...SHADOWS,
    ...BLURS,
    ...OPACITIES,
    ...MOTION,
    ...LAYERS,
    ...EDGES,
  ])
    v[name] = style?.getPropertyValue(`--${name}`).trim() ?? ''
  for (const k of [...SPACING.map(s => `spacing-${s}`), ...RADII.map(r => `radius-${r}`)])
    v[k] = style?.getPropertyValue(`--${k}`).trim() ?? ''
  values.value = v
}
onMounted(measure)
watch(() => `${kit.theme} ${kit.accent} ${kit.density}`, measure)

const block = 'flex flex-col gap-3'
const caption = 'text-caption text-ink-muted tabular-nums'
</script>

<template>
  <div ref="page" class="flex flex-col gap-8">
    <div :class="block">
      <h3 class="m-0 text-heading">Colore · Scuro, Nero, Chiaro</h3>
      <div class="grid grid-cols-3 gap-4">
        <div
          v-for="t in THEMES"
          :key="t"
          :data-theme="t"
          class="flex flex-col gap-1 rounded-lg bg-bg p-4 text-ink"
        >
          <span class="hidden" :data-probe="t" />
          <p class="m-0 text-subhead">{{ t }}</p>
          <div v-for="c in COLOURS" :key="c" class="flex items-center gap-3">
            <span
              class="size-icon-lg shrink-0 rounded-xs border border-outline-variant"
              :style="{ background: `var(--${c})` }"
            />
            <span class="text-caption">{{ c }}</span>
            <span :class="caption" class="ml-auto">{{ values[`${t}:${c}`] }}</span>
          </div>
        </div>
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Accenti · nel tema scelto</h3>
      <div class="grid grid-cols-5 gap-4">
        <div
          v-for="a in ACCENT_IDS"
          :key="a"
          :data-accent="a"
          class="flex flex-col gap-1 rounded-lg bg-surface p-4"
        >
          <span class="hidden" :data-probe="a" />
          <p class="m-0 text-subhead">{{ a }}</p>
          <span
            class="flex h-control items-center justify-center rounded-full bg-accent px-4 text-label text-on-accent"
            >Gioca</span
          >
          <span
            class="flex h-control items-center justify-center gap-1 rounded-full bg-selected px-4 text-label text-on-selected"
          >
            <Check class="size-icon-sm text-selected-mark" :stroke-width="3" />Scelto
          </span>
          <div v-for="c in ACCENT_ROLES" :key="c" class="flex items-center gap-2">
            <span class="size-icon shrink-0 rounded-xs" :style="{ background: `var(--${c})` }" />
            <span class="text-caption">{{ c }}</span>
            <span :class="caption" class="ml-auto">{{ values[`${a}:${c}`] }}</span>
          </div>
        </div>
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Tipografia · {{ kit.density }}</h3>
      <div v-for="r in ROLES" :key="r" class="flex items-baseline gap-4">
        <span :class="caption" class="w-24 shrink-0">{{ own(r) }}</span>
        <span :style="typeStyle(r)">Pocket Quest Advance · 14 h 20 min</span>
      </div>
      <div class="flex items-end gap-6 font-pixel">
        <span v-for="s in PIXEL_CELLS" :key="s" :style="{ fontSize: s, lineHeight: 1 }">ED</span>
        <span :class="caption">Geist Pixel, a cella intera</span>
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Spaziatura</h3>
      <div v-for="s in SPACING" :key="s" class="flex items-center gap-4">
        <span :class="caption" class="w-24 shrink-0">p-{{ s }} · {{ values[`spacing-${s}`] }}</span>
        <span class="h-3 bg-accent" :style="{ width: `var(--spacing-${s.replace('.', '\\.')})` }" />
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Misure e pagina · {{ kit.density }}</h3>
      <div class="grid grid-cols-3 gap-x-8 gap-y-1">
        <span v-for="s in [...SIZES, ...LAYOUT]" :key="s" :class="caption"
          >{{ s }} · {{ values[s] }}</span
        >
      </div>
      <div class="flex items-end gap-3">
        <span
          v-for="s in ['control-sm', 'control', 'control-lg']"
          :key="s"
          class="flex items-center rounded-full bg-tonal px-4 text-label"
          :style="{ height: `var(--size-${own(s)})` }"
          >{{ own(s) }}</span
        >
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Raggi</h3>
      <div class="flex flex-wrap gap-4">
        <div v-for="r in RADII" :key="r" class="flex flex-col items-center gap-1">
          <span
            class="size-16 border border-outline bg-surface"
            :style="{ borderRadius: `var(--radius-${r})` }"
          />
          <span :class="caption">{{ r }} · {{ values[`radius-${r}`] }}</span>
        </div>
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Elevazione, bordi, opacità</h3>
      <div class="flex flex-wrap gap-6 rounded-lg bg-bg p-6">
        <div v-for="s in SHADOWS" :key="s" class="flex flex-col items-center gap-2">
          <span class="size-16 rounded-lg bg-surface-high" :style="{ boxShadow: `var(--${s})` }" />
          <span :class="caption">{{ s }}</span>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-x-8 gap-y-1">
        <span v-for="s in [...BLURS, ...EDGES, ...OPACITIES]" :key="s" :class="caption"
          >{{ s }} · {{ values[s] }}</span
        >
      </div>
    </div>

    <div :class="block">
      <h3 class="m-0 text-heading">Movimento e livelli</h3>
      <div class="grid grid-cols-3 gap-x-8 gap-y-1">
        <span v-for="s in [...MOTION, ...LAYERS]" :key="s" :class="caption"
          >{{ s }} · {{ values[s] }}</span
        >
      </div>
      <div class="grid grid-cols-4 gap-4">
        <div v-for="a in ANIMATIONS" :key="a" class="flex flex-col gap-2 rounded-lg bg-bg p-3">
          <div class="flex h-24 items-center justify-center overflow-hidden rounded-md bg-surface">
            <span
              :key="runs[a] ?? 0"
              class="size-16 rounded-lg bg-surface-highest"
              :class="a"
              :style="a === 'ed-slot-move' ? { '--slot-from-x': '-48px' } : undefined"
            />
          </div>
          <span :class="caption">{{ a }}</span>
          <Button :icon="RotateCcw" @click="replay(a)">Riproduci</Button>
        </div>
        <div v-for="a in STAGGERS" :key="a" class="flex flex-col gap-2 rounded-lg bg-bg p-3">
          <div
            :key="runs[a] ?? 0"
            class="flex h-24 flex-col justify-center gap-1 rounded-md bg-surface px-3"
            :class="a"
          >
            <span
              v-for="n in STAGGER_ROWS"
              :key="n"
              class="h-1.5 w-full rounded-full bg-surface-highest"
            />
          </div>
          <span :class="caption">{{ a }}</span>
          <Button :icon="RotateCcw" @click="replay(a)">Riproduci</Button>
        </div>
        <div v-for="a in TRANSITIONS" :key="a" class="flex flex-col gap-2 rounded-lg bg-bg p-3">
          <div class="flex h-24 items-center justify-center overflow-hidden rounded-md bg-surface">
            <span
              class="size-16 rounded-lg bg-surface-highest"
              :class="[a, { 'is-leaving': a === 'ed-qm-game' && !moved[a] }]"
              :style="shift(a)"
            />
          </div>
          <span :class="caption">{{ a }}</span>
          <Button :icon="RotateCcw" @click="toggle(a)">Sposta</Button>
        </div>
      </div>
    </div>
  </div>
</template>
