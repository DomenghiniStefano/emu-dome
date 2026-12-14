<script setup lang="ts">
// «Stai cambiando le impostazioni di:» (ScopeSelector), fixed at the top of a page while it
// scrolls: the levels as cards («Tutti i giochi», «Giochi <console> ▾» with its console menu,
// «Solo questo gioco» when opened for a game), «Mostra solo le impostazioni modificate», and the
// sentence saying what a change does at the level chosen. The levels are a RadioGroup: the arrows
// along the row choose, A / a click choose the one focused.
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Disc3, Gamepad2, Layers } from '@lucide/vue'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { RadioGroup, RadioGroupItem } from '@/design-system-legacy/components/radio-group'
import { Switch } from '@/design-system-legacy/components/switch'
import type { ConsoleId, SettingLevel } from '@/emu'
import type { GameFocus } from '@/lib/gameDetails'
import SettingSelect from './SettingSelect.vue'
import type { EditLevel } from './settingsPage'

const props = defineProps<{
  levels: EditLevel[]
  effective: EditLevel
  contextConsole: ConsoleId | null
  consoleOptions: { id: string; text: string }[]
  gameFocus: GameFocus | null
  levelName: (level: SettingLevel) => string
  /** «Le voci in grigio valgono per tutti i giochi…», when the page has such rows. */
  lockedNote: string
}>()
const onlyChanged = defineModel<boolean>('onlyChanged', { required: true })
const emit = defineEmits<{ level: [EditLevel]; pickConsole: [string] }>()
const { t } = useI18n()

// One column per level, as Tailwind's own classes (repeat(n, minmax(0, 1fr))); one column under
// the `scope-stack` window width (a phone upright), so the names fit on their line.
const COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }
const columns = computed(() => COLUMNS[props.levels.length] ?? 'grid-cols-1')

const ICONS: Record<EditLevel, Component> = { global: Layers, console: Gamepad2, game: Disc3 }

/** The levels offered: a console's only with a console in context, a game's only for a game. */
const shown = computed(() =>
  (['global', 'console', 'game'] as const).filter(
    l =>
      l === 'global' ||
      (l === 'console' && props.levels.includes('console') && props.contextConsole !== null) ||
      (l === 'game' && props.levels.includes('game') && props.gameFocus !== null),
  ),
)

/** The line under a level's name. */
function sub(l: EditLevel): string {
  if (l === 'console' && props.contextConsole)
    return t('settingsUi.scope.consoleSub', { short: t(`consoleShort.${props.contextConsole}`) })
  if (l === 'game' && props.gameFocus) return props.gameFocus.title
  return t('settingsUi.scope.globalSub')
}

function choose(value: unknown) {
  const l = shown.value.find(x => x === value)
  if (l) emit('level', l)
}

/** What a change does at the level chosen. */
const line = computed(() => {
  if (props.effective === 'game' && props.gameFocus)
    return t('settingsUi.scope.gameLine', { title: props.gameFocus.title })
  if (props.effective === 'console' && props.contextConsole)
    return t('settingsUi.scope.consoleLine', { console: t(`console.${props.contextConsole}`) })
  return t('settingsUi.scope.globalLine')
})
</script>

<template>
  <!-- Thick glass with a panel's corners: the legacy-glass's material, edge and shadow, its
       own corners. Sticks over the rows that scroll under it, except on a phone (#127): there
       it would cover most of a short window (on its side, half of it), so it scrolls away with
       the page. -->
  <div
    class="legacy-glass-thick-flat sticky top-legacy-0 z-legacy-sticky flex flex-col gap-legacy-8 rounded-legacy-panel border border-legacy-line px-legacy-12 py-legacy-8 shadow-legacy-glass touch:static scope-short:flex-row scope-short:flex-wrap scope-short:items-center scope-short:gap-x-legacy-12 scope-short:gap-y-legacy-0 scope-short:py-legacy-4"
    role="region"
    :aria-label="t('settingsUi.scopeRegion')"
  >
    <div class="flex flex-wrap items-center justify-between gap-legacy-12 scope-short:contents">
      <div
        class="text-legacy-heading scope-short:order-1 scope-short:text-legacy-body scope-short:font-legacy-semibold"
      >
        {{ t('settingsUi.scopeTitle') }}
      </div>
      <!-- 6 / 1 padding: what the browser gave the button this used to be -->
      <label
        class="flex cursor-pointer items-center gap-legacy-8 px-legacy-6 py-px font-legacy-medium text-legacy-ink-muted scope-short:order-3"
      >
        {{ t('settingsUi.onlyChanged') }}
        <!-- no glow when on, unlike a setting's switch (as the bar's own switch was) -->
        <Switch v-model="onlyChanged" class="data-[state=checked]:shadow-none" />
      </label>
    </div>
    <RadioGroup
      :model-value="effective"
      class="grid gap-legacy-8 max-scope-stack:grid-cols-1 scope-short:order-2 scope-short:flex scope-short:flex-1 scope-short:flex-wrap scope-short:gap-legacy-4"
      :class="columns"
      :aria-label="t('settingsUi.scopeTitle')"
      @update:model-value="choose"
    >
      <RadioGroupItem v-for="l in shown" :key="l" :value="l">
        <!-- «Giochi <console> ▾» holds the console's own menu: a card, not a button around it;
             picking a console also selects this level. -->
        <Card
          :as="l === 'console' ? 'div' : 'button'"
          :variant="CardVariant.RaisedAccent"
          :selected="effective === l"
          class="flex-row items-start gap-legacy-8 scope-short:items-center scope-short:whitespace-nowrap"
        >
          <component
            :is="ICONS[l]"
            class="shrink-0"
            :size="20"
            :stroke-width="1.75"
            aria-hidden="true"
          />
          <span class="flex flex-col gap-legacy-2">
            <!-- the menu's taller trigger holds the title's one line, so both cards' words
                 sit on the same lines; on a phone the trigger is the touch target's height
                 and keeps it, so the line under it is not overlapped (#127) -->
            <span v-if="l === 'console' && contextConsole" class="flex h-lh touch:h-auto">
              <SettingSelect
                in-title
                :label="t('settingsUi.scope.consolePick')"
                :value="contextConsole"
                :options="consoleOptions"
                @pick="id => emit('pickConsole', id)"
                @click.stop
              />
            </span>
            <span v-else class="font-legacy-semibold">{{ levelName(l) }}</span>
            <span class="text-legacy-caption text-legacy-ink-muted scope-short:hidden">{{
              sub(l)
            }}</span>
          </span>
        </Card>
      </RadioGroupItem>
    </RadioGroup>
    <div class="text-legacy-ink-muted scope-short:sr-only">{{ line }} {{ lockedNote }}</div>
  </div>
</template>
