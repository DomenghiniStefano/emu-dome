<script setup lang="ts">
// Ridisegno 2 · 03: where the Settings' values apply (the package's ScopeBar, DS.md «ScopeBar»):
// «Valgono per» over the voices `Tutti i giochi · <Console ⌄> · Un gioco ⌄`, the note under them,
// and «Mostra solo le modificate». It decides what the rows under it change (SettingRow).
//
// - `consoles` (`v-model:console`): the console voice shows the chosen one (its `short` name on
//   the phone, «GBA»); `game`: the chosen game's name, shown on the game voice (none: «Un gioco»).
//   With the game as the level the console is the game's: the screen keeps `console` on it, the
//   voice has no ⌄.
// - `v-model` the level (`ScopeKind`); `kinds` the voices (the three by default).
// - A press (tap, click, A, Enter, Space; scopeBar.ts `pressScope`): a voice not chosen is chosen;
//   the console chosen opens its picker; «Un gioco» with no game is chosen and opens the game's
//   picker at once; the game chosen opens it again. The picker: on the phone a sheet (the consoles'
//   RadioGroup, SelectSheet; the game's Dialog), on the computer and in TV a list under the voice
//   (ScopeMenu). The game's picker is the screen's (`#game` slot, its search and its games): it
//   sets `game` and calls `close`. Closed with no game chosen, the level goes back to the voice
//   before. The focus goes back to the voice.
// - A radio group «Valgono per»; a voice with ⌄ is named whole («Console: Game Boy Advance», its
//   visible name hidden) and, when a second press opens it, described by what that does. The
//   keyboard's ← → move and choose (never «Un gioco» with no game, which needs its picker), never
//   open; the controller's move the focus, A chooses.
// - `step(dir)`: L2 / R2 in TV, the level before or after without opening, false at an end.
// - `#actions`: the screen's actions on the bar's line, after the filter (Settings' «Ripristina
//   tutte»); on the phone under the filter.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { Check, ChevronDown, Info } from '@lucide/vue'
import { Dialog } from '@/design-system/components/dialog'
import { SelectSheet, type SelectOption } from '@/design-system/components/select'
import {
  SELECT_LONG,
  SELECT_MARK,
  SELECT_MARK_GLYPH,
  SELECT_OPTION,
  SELECT_OPTION_TEXT,
  SELECT_SHORT,
} from '@/design-system/components/select/variants'
import { Switch } from '@/design-system/components/switch'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import ScopeMenu from './ScopeMenu.vue'
import {
  SCOPE_KINDS,
  ScopeKind,
  ScopePick,
  lastWord,
  picks,
  pressScope,
  stepScope,
} from './scopeBar'
import {
  BAR,
  BAR_ACTIONS,
  BAR_CARET,
  BAR_END,
  BAR_FILTER,
  BAR_HIT,
  BAR_LABEL,
  BAR_LAST,
  BAR_NAME,
  BAR_NAME_TEXT,
  BAR_NAME_WHOLE,
  BAR_NONE,
  BAR_NONE_NOTE,
  BAR_NOTE,
  BAR_OPT,
  BAR_OPTS,
  BAR_PICKHINT,
  BAR_TICK,
  BAR_TOP,
  SCOPE_NONE_ICON,
  SCOPE_NONE_NOTE,
  SCOPE_RADIO,
} from './variants'

const props = withDefaults(
  defineProps<{
    consoles?: readonly SelectOption[]
    game?: string
    /** The voices; none: the row that takes the bar's place, `note` or «Valgono per tutta
     * l’app.» (`ed-scope--none`), with the filter if `filter`. */
    kinds?: readonly ScopeKind[]
    note?: string
    filter?: boolean
  }>(),
  { consoles: () => [], kinds: () => SCOPE_KINDS },
)
const level = defineModel<ScopeKind>({ default: ScopeKind.All })
const consoleValue = defineModel<string>('console', { default: '' })
const changedOnly = defineModel<boolean>('changedOnly', { default: false })
defineSlots<{ game?: (p: { close: () => void }) => unknown; actions?: () => unknown }>()
const texts = useDsTexts()

const id = useId()
const ids = { label: `${id}-label`, filter: `${id}-filter` }
const nameId = (k: ScopeKind) => `${id}-${k}-name`
const hintId = (k: ScopeKind) => `${id}-${k}-hint`

const none = computed(() => props.kinds.length === 0)
const state = computed(() => ({ level: level.value, hasGame: props.game !== undefined }))
const isPick = (k: ScopeKind) => picks(k, state.value)
const chosenConsole = computed(() => props.consoles.find(o => o.value === consoleValue.value))

/** The voice's visible name, whole and the phone's short one. */
function names(k: ScopeKind): { long: string; short: string } {
  if (k === ScopeKind.Console) {
    const c = chosenConsole.value
    return { long: c?.label ?? '', short: c?.short ?? c?.label ?? '' }
  }
  const name = k === ScopeKind.Game ? (props.game ?? texts.value.scopeGame) : texts.value.scopeAll
  return { long: name, short: name }
}
/** A voice with ⌄ is named whole on its radio. */
function fullName(k: ScopeKind): string | undefined {
  if (!isPick(k)) return undefined
  if (k === ScopeKind.Console)
    return texts.value.scopeConsole.replace('{name}', chosenConsole.value?.label ?? '')
  return props.game === undefined
    ? texts.value.scopeGame
    : texts.value.scopeGameName.replace('{name}', props.game)
}
/** What a second press does, for a screen reader (`ed-scope__pickhint`). */
function hint(k: ScopeKind): string | undefined {
  if (k === ScopeKind.Console && isPick(k) && level.value === k)
    return texts.value.scopeConsoleAgain
  if (k !== ScopeKind.Game) return undefined
  if (props.game === undefined) return texts.value.scopeGameOpens
  return level.value === k ? texts.value.scopeGameAgain : undefined
}

// The picker open, where it shows (a sheet on the phone), and the level to go back to.
const opened = ref<ScopePick>(ScopePick.None)
const sheet = ref(false)
let before: ScopeKind | null = null
const root = ref<HTMLElement | null>(null)

// Stuck: its page has scrolled and it stands at the top of the scroller.
const stuck = ref(false)
function scrolled(e: Event) {
  const el = root.value
  const by = e.target
  if (!el || !(by instanceof Element) || !by.contains(el)) return
  const top = el.getBoundingClientRect().top - by.getBoundingClientRect().top
  stuck.value = by.scrollTop > 0 && top <= parseFloat(getComputedStyle(by).paddingTop || '0') + 1
}
// Scroll events do not bubble: heard on their way down.
onMounted(() => document.addEventListener('scroll', scrolled, true))
onBeforeUnmount(() => document.removeEventListener('scroll', scrolled, true))
const radios = new Map<ScopeKind, HTMLInputElement>()
const keep = (k: ScopeKind) => (el: unknown) => {
  if (el instanceof HTMLInputElement) radios.set(k, el)
  else radios.delete(k)
}
const onPhone = () =>
  root.value?.closest('[data-density]')?.getAttribute('data-density') === 'touch'

function press(k: ScopeKind) {
  const r = pressScope(k, state.value)
  if (r.open === ScopePick.Game && props.game === undefined && level.value !== k)
    before = level.value
  level.value = r.level
  if (r.open === ScopePick.None) return
  sheet.value = onPhone()
  opened.value = r.open
}
/** `focus`: the voice takes the focus back (not after a press outside, which goes where it was). */
function close(focus = true) {
  const was = opened.value
  if (was === ScopePick.None) return
  opened.value = ScopePick.None
  const back = before
  before = null
  // After the screen's `game` has arrived (it sets it, then calls `close`, in one go). The sheets
  // give the focus back themselves; the list under the voice is gone with it.
  void nextTick(() => {
    if (props.game === undefined && back !== null) level.value = back
    if (focus && !sheet.value)
      radios.get(was === ScopePick.Console ? ScopeKind.Console : ScopeKind.Game)?.focus()
  })
}
function chooseConsole(value: string) {
  consoleValue.value = value
  close()
}
const sheetOpen = (p: ScopePick) =>
  computed({
    get: () => sheet.value && opened.value === p,
    set: (v: boolean) => {
      if (!v) close()
    },
  })
const consoleSheet = sheetOpen(ScopePick.Console)
const gameSheet = sheetOpen(ScopePick.Game)

// The radio's click comes from a press on the voice, or Enter / the controller's A (nav.ts's
// `confirm` clicks it): the browser checks it as the bar does (`pressScope` always lands on the
// voice pressed), so its check is never cancelled (a cancelled click puts the old one back after
// Vue's patch). Space is taken here: on a voice already chosen the browser sends no click, and the
// chosen voice is where a second press opens its list.
function click(k: ScopeKind) {
  press(k)
}
function keys(e: KeyboardEvent, k: ScopeKind) {
  if (e.key === ' ') {
    e.preventDefault()
    press(k)
    return
  }
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  if (!dir) return
  const next = props.kinds[props.kinds.indexOf(k) + dir]
  if (!next) return
  e.preventDefault()
  radios.get(next)?.focus()
  if (!(next === ScopeKind.Game && props.game === undefined)) level.value = next
}

function step(dir: -1 | 1): boolean {
  const next = stepScope(props.kinds, state.value, dir)
  if (next === null) return false
  level.value = next
  return true
}
defineExpose({ step })
</script>

<template>
  <!-- `data-nav-sticky`: in TV the rows scroll under it, and ↑ still reaches them (nav.ts). -->
  <div
    ref="root"
    data-slot="ed-scope"
    :data-scope-none="none ? '' : undefined"
    data-nav-sticky
    :data-stuck="stuck ? '' : undefined"
    :class="cn(BAR, none && BAR_NONE)"
  >
    <div data-slot="ed-scope__top" data-nav-row :class="BAR_TOP">
      <p v-if="none" data-slot="ed-scope__note" :class="cn(SCOPE_NONE_NOTE, BAR_NONE_NOTE)">
        <Info :class="SCOPE_NONE_ICON" aria-hidden="true" /><span>{{
          note ?? texts.scopeAppWide
        }}</span>
      </p>
      <p v-else :id="ids.label" data-slot="ed-scope__label" :class="BAR_LABEL">
        {{ texts.scopeFor }}
      </p>
      <div data-slot="ed-scope__end" :class="BAR_END">
        <label v-if="filter" data-slot="ed-scope__filter" :class="BAR_FILTER">
          <span :id="ids.filter">{{ texts.scopeShowChanged }}</span>
          <Switch v-model="changedOnly" :labelledby="ids.filter" />
        </label>
        <div v-if="$slots.actions" data-slot="ed-scope__actions" :class="BAR_ACTIONS">
          <slot name="actions" />
        </div>
      </div>
    </div>
    <div
      v-if="!none"
      data-slot="ed-scope__opts"
      data-nav-row
      role="radiogroup"
      :aria-labelledby="ids.label"
      :class="BAR_OPTS"
    >
      <div
        v-for="k in kinds"
        :key="k"
        data-slot="ed-scope__opt"
        :data-scope="k"
        :data-pick="isPick(k) ? '' : undefined"
        :class="BAR_OPT"
      >
        <label data-slot="ed-scope__hit" :class="BAR_HIT">
          <input
            :ref="keep(k)"
            type="radio"
            data-ring="inner"
            :name="ids.label"
            :value="k"
            :checked="level === k"
            :aria-label="fullName(k)"
            :aria-labelledby="isPick(k) ? undefined : nameId(k)"
            :aria-describedby="hint(k) ? hintId(k) : undefined"
            :class="SCOPE_RADIO"
            @click="click(k)"
            @keydown="keys($event, k)"
          />
        </label>
        <span
          :id="nameId(k)"
          data-slot="ed-scope__name"
          :aria-hidden="isPick(k) ? 'true' : undefined"
          :class="BAR_NAME"
        >
          <Check v-if="level === k" :class="BAR_TICK" aria-hidden="true" />
          <span
            v-for="(n, i) in names(k).long === names(k).short
              ? [names(k).long]
              : [names(k).long, names(k).short]"
            :key="i"
            :class="
              cn(
                BAR_NAME_TEXT,
                (k === ScopeKind.All || (k === ScopeKind.Game && game === undefined)) &&
                  BAR_NAME_WHOLE,
                names(k).long !== names(k).short && (i === 0 ? SELECT_LONG : SELECT_SHORT),
              )
            "
            >{{ lastWord(n)[0]
            }}<span data-slot="ed-scope__last" :class="BAR_LAST"
              >{{ lastWord(n)[1]
              }}<ChevronDown v-if="isPick(k)" :class="BAR_CARET" aria-hidden="true" /></span
          ></span>
        </span>
        <span v-if="hint(k)" :id="hintId(k)" data-slot="ed-scope__pickhint" :class="BAR_PICKHINT">{{
          hint(k)
        }}</span>
        <ScopeMenu
          v-if="!sheet && opened === ScopePick.Console && k === ScopeKind.Console"
          :label="texts.scopeConsoles"
          listbox
          @close="close"
        >
          <button
            v-for="o in consoles"
            :key="o.value"
            type="button"
            role="option"
            data-slot="ed-option"
            data-ring="inset"
            :aria-selected="o.value === consoleValue"
            :data-state="o.value === consoleValue ? 'checked' : 'unchecked'"
            :data-nav-initial="o.value === consoleValue ? '' : undefined"
            :disabled="o.disabled"
            :data-disabled="o.disabled ? '' : undefined"
            :class="SELECT_OPTION"
            @click="chooseConsole(o.value)"
            @keydown.enter.prevent="chooseConsole(o.value)"
          >
            <span :class="SELECT_OPTION_TEXT">{{ o.label }}</span>
            <span :class="SELECT_MARK" aria-hidden="true"
              ><Check :class="SELECT_MARK_GLYPH"
            /></span>
          </button>
        </ScopeMenu>
        <ScopeMenu
          v-if="!sheet && opened === ScopePick.Game && k === ScopeKind.Game"
          :label="texts.scopeGamePick"
          @close="close"
        >
          <slot name="game" :close="close" />
        </ScopeMenu>
      </div>
    </div>
    <p v-if="!none" data-slot="ed-scope__note" role="status" :class="BAR_NOTE">{{ note }}</p>
    <SelectSheet
      v-model="consoleValue"
      v-model:open="consoleSheet"
      :title="texts.scopeConsoles"
      :options="consoles"
    />
    <Dialog v-model:open="gameSheet" :title="texts.scopeGamePick" :text="texts.scopeGamePickText">
      <slot name="game" :close="close" />
    </Dialog>
  </div>
</template>
