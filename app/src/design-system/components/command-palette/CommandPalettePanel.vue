<script setup lang="ts">
// The search everywhere's panel (Kit «CommandPalette», `ed-palette`): the field, the results by
// group (Giochi, Azioni, Impostazioni), and the keys. CommandPalette puts it under Reka's Dialog;
// the Kit draws it at rest. The caller searches: it gets `query` and gives `items`.
//
// - The first result is active as soon as the results change. The arrows (the d-pad) move the
//   active one while the focus stays in the field (`aria-activedescendant`); Enter (A) or a press
//   opens it: `open` with the item. Esc (B) closes: `close`. On the phone there is no cursor: a
//   result is touched, «Chiudi la ricerca» closes.
// - TV, the system's keyboard (Kit «In TV, con la tastiera a schermo»): while the field has the
//   focus the keyboard is up, and the d-pad and A are its own; its «Cerca» key (Enter) or B puts
//   it away and the focus goes to the results, the first one active; there B closes the search,
//   and up from the first result goes back to the field.
// - `lead` slot (`{ item }`): for an item without an icon, a game's cover thumbnail.
// - `keys`: TV's names of the controller's confirm and back keys (A, B by default).
// - The number of results is said once, when the typing stops, in a hidden `status`.
// - Ridisegno 27 (frames r13-x02, r06-x01): nothing found says so above the near misses
//   («Forse cercavi», the `Suggestions` group); a result that cannot be chosen here is
//   unavailable (its reason in `sub`), never active, skipped by the arrows; an action's shortcut
//   shows as keys at its end (`keys`).
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { injectDialogRootContext } from 'reka-ui'
import type { NavAction } from '@/generated/NavAction'
import { useNavScope } from '@/nav'
import { useDsTexts } from '@/design-system/lib/texts'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import { Input, InputType } from '@/design-system/components/input'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { ListItem } from '@/design-system/components/list'
import { ShellLayout, useShellLayout } from '@/design-system/components/app-shell/appShell'
import { AppBarBack } from '@/design-system/components/app-shell'
import { textParts } from '@/design-system/components/tester-card/testerCard'
import { ED_EMPTY, ED_EMPTY_COMPACT } from '@/design-system/components/empty-state/variants'
import {
  PaletteGroup,
  type PaletteItem,
  drawnOrder,
  groupResults,
  markParts,
  nextEnabled,
} from './commandPalette'
import {
  PALETTE,
  PALETTE_EMPTY,
  PALETTE_EMPTY_ILLO,
  PALETTE_EMPTY_TEXT,
  PALETTE_EMPTY_TITLE,
  PALETTE_ENTER_BACK,
  PALETTE_ENTER_FIELD,
  PALETTE_ENTER_RESULTS,
  PALETTE_ENTER_STAGGER,
  PALETTE_FIELD,
  PALETTE_FRAME,
  PALETTE_GROUP,
  PALETTE_GROUP_LABEL,
  PALETTE_HINTS,
  PALETTE_MARK,
  PALETTE_RESULTS,
  PALETTE_SR,
  PALETTE_TOP,
  PALETTE_TV_HINTS,
} from './variants'

const props = withDefaults(
  defineProps<{
    items: readonly PaletteItem[]
    keys?: { confirm: string; back: string }
  }>(),
  { keys: () => ({ confirm: 'A', back: 'B' }) },
)
const query = defineModel<string>('query', { default: '' })
const emit = defineEmits<{ open: [item: PaletteItem]; close: [] }>()
defineSlots<{
  lead?: (p: { item: PaletteItem }) => unknown
  /** CommandPalette's hidden «Cerca» (Reka's DialogTitle, which names the dialog). */
  title?: () => unknown
  /** TV: the connected controller's confirm / back key, in place of `keys`' letters (Ridisegno
   * 27: a PlayStation pad's shapes are icons). */
  'confirm-key'?: () => unknown
  'back-key'?: () => unknown
  /** Ridisegno 2 · 02: the empty state's illustration (R2-04's Domì), above «Nessun risultato». */
  empty?: () => unknown
}>()

// The keyboard's key that closes, the same in every language.
const ESC = 'Esc'
// How long the typing must stop before the count is said.
const COUNT_DELAY_MS = 600

const texts = useDsTexts()
const root = useTemplateRef<HTMLElement>('root')
const results = useTemplateRef<HTMLElement>('results')
const layout = useShellLayout(root)
const tv = computed(() => layout.value === ShellLayout.Tv)
const touch = computed(() => layout.value === ShellLayout.Touch)

const grouped = computed(() => groupResults(props.items))
const ordered = computed(() => drawnOrder(props.items))
// The first result that can be chosen (Ridisegno 27: one unavailable here is skipped).
const first = () => Math.max(0, nextEnabled(ordered.value, 0, 1))
const active = ref(first())
watch(
  () => props.items,
  () => (active.value = first()),
)

const listId = useId()
const optionId = (i: number) => `${listId}-${i}`
// No active result on the phone, nor when none can be chosen.
const hasActive = computed(() => {
  const item = ordered.value[active.value]
  return !!item && !item.disabled && !touch.value
})
const activeId = computed(() => (hasActive.value ? optionId(active.value) : undefined))
const groupName = (group: string) =>
  ({
    games: texts.value.paletteGames,
    actions: texts.value.paletteActions,
    settings: texts.value.paletteSettings,
    suggestions: texts.value.paletteSuggestions,
  })[group]
const emptyParts = computed(() => textParts(texts.value.paletteEmpty))
// Nothing found; the near misses («Forse cercavi») may still be listed under it.
const empty = computed(
  () => query.value.trim() !== '' && ordered.value.every(i => i.group === PaletteGroup.Suggestions),
)

// TV: the system's keyboard is up while the field has the focus.
const keyboard = ref(false)
const input = () => root.value?.querySelector<HTMLInputElement>('input') ?? null
const panel = useTemplateRef<HTMLElement>('panel')
// The keyboard goes away and the focus to the results, the first one active; with no results to
// the panel itself (focusable in TV), so the focus never stays in the field with the keyboard
// marked away: up goes back to the field (and the keyboard comes up), B closes.
function keyboardAway() {
  keyboard.value = false
  active.value = first()
  if (ordered.value.length > 0) results.value?.focus()
  else panel.value?.focus()
}
// B and Esc, one rule (Kit «In TV, con la tastiera a schermo»): with the keyboard up it goes
// away first; otherwise the search closes.
function back() {
  if (tv.value && keyboard.value) keyboardAway()
  else emit('close')
}
defineExpose({ back })
function onFocusIn(e: FocusEvent) {
  if (tv.value && e.target === input()) keyboard.value = true
}
// The keyboard's «Cerca» key is Enter on the field: it puts the keyboard away, and goes no further.
function onEnter(e: KeyboardEvent) {
  if (!tv.value || !keyboard.value) return
  e.preventDefault()
  e.stopPropagation()
  keyboardAway()
}

function openActive() {
  const item = ordered.value[active.value]
  if (item && !item.disabled) emit('open', item)
}
// The next result that can be chosen going `step`; -1 at the end.
const stepTo = (step: 1 | -1) => nextEnabled(ordered.value, active.value + step, step)
const KEYBOARD_OWNS: readonly NavAction[] = ['up', 'down', 'left', 'right', 'confirm', 'back']
function own(action: NavAction): boolean {
  if (tv.value && keyboard.value) {
    if (action === 'back') back()
    return KEYBOARD_OWNS.includes(action)
  }
  switch (action) {
    case 'up': {
      const to = ordered.value.length > 0 ? stepTo(-1) : -1
      // TV: up from the first result (or from the panel, with none) goes back to the field.
      if (to < 0 && tv.value) {
        input()?.focus()
        return true
      }
      // At the first result there is nowhere to go: the step goes on (item 36).
      if (to < 0) return false
      active.value = to
      return true
    }
    case 'down': {
      const to = stepTo(1)
      if (to < 0) return false
      active.value = to
      return true
    }
    case 'confirm':
      openActive()
      return true
    case 'back':
      back()
      return true
    default:
      return false
  }
}
// Open (inside Reka's Dialog), it is a nav scope: the steps stay inside it.
if (injectDialogRootContext(null)) useNavScope(root, { own, back: () => emit('close') })

// The count, said once the typing stops.
const status = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(
    () => (status.value = texts.value.paletteCount(ordered.value.length)),
    COUNT_DELAY_MS,
  )
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="root" data-slot="ed-palette-frame" :class="PALETTE_FRAME" @focusin="onFocusIn">
    <slot name="title" />
    <div ref="panel" data-slot="ed-palette" :tabindex="tv ? -1 : undefined" :class="PALETTE">
      <div data-slot="ed-palette__top" :class="PALETTE_TOP">
        <AppBarBack
          v-if="touch"
          :label="texts.paletteCloseSearch"
          :class="PALETTE_ENTER_BACK"
          @back="emit('close')"
        />
        <Input
          v-model="query"
          :type="InputType.Palette"
          :class="[PALETTE_FIELD, PALETTE_ENTER_FIELD]"
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          :aria-controls="listId"
          :aria-activedescendant="tv ? undefined : activeId"
          :aria-label="texts.palettePlaceholder"
          :placeholder="touch ? texts.palettePlaceholderTouch : texts.palettePlaceholder"
          data-nav-initial
          @keydown.enter="onEnter"
        />
      </div>
      <div
        v-if="empty"
        data-slot="ed-empty"
        data-compact
        :class="[PALETTE_EMPTY, ED_EMPTY, ED_EMPTY_COMPACT]"
      >
        <div v-if="$slots.empty" data-slot="ed-empty__illo" :class="PALETTE_EMPTY_ILLO">
          <slot name="empty" />
        </div>
        <p data-slot="ed-empty__title" :class="PALETTE_EMPTY_TITLE">
          <template v-for="(part, i) in emptyParts" :key="i">{{
            'place' in part ? query : part.text
          }}</template>
        </p>
        <p data-slot="ed-empty__text" :class="PALETTE_EMPTY_TEXT">{{ texts.paletteEmptyHint }}</p>
      </div>
      <div
        :id="listId"
        ref="results"
        data-slot="ed-palette__results"
        role="listbox"
        :aria-label="texts.paletteResults"
        :aria-activedescendant="tv && !keyboard ? activeId : undefined"
        :tabindex="tv ? -1 : undefined"
        :class="[PALETTE_RESULTS, PALETTE_ENTER_RESULTS, touch && PALETTE_ENTER_STAGGER]"
      >
        <div
          v-for="g in grouped"
          :key="g.group"
          role="group"
          :aria-labelledby="`${listId}-g-${g.group}`"
          :class="PALETTE_GROUP"
        >
          <p
            :id="`${listId}-g-${g.group}`"
            data-slot="ed-group-label"
            aria-hidden="true"
            :class="PALETTE_GROUP_LABEL"
          >
            {{ groupName(g.group) }}
          </p>
          <ListItem
            v-for="{ item, index } in g.items"
            :id="optionId(index)"
            :key="item.id"
            as="div"
            role="option"
            :aria-selected="index === active && hasActive ? 'true' : 'false'"
            :icon="item.icon"
            :sub="item.sub"
            :value="item.value"
            :disabled="item.disabled"
            @click="emit('open', item)"
          >
            <template v-if="item.keys?.length" #trail
              ><KbdRow
                ><Kbd v-for="k in item.keys" :key="k">{{ k }}</Kbd></KbdRow
              ></template
            >
            <template v-if="$slots.lead && !item.icon" #lead
              ><slot name="lead" :item="item"
            /></template>
            <template #title>
              <template v-for="(part, pi) in markParts(item.title, query)" :key="pi">
                <mark v-if="part.mark" :class="PALETTE_MARK">{{ part.text }}</mark>
                <template v-else>{{ part.text }}</template>
              </template>
            </template>
          </ListItem>
        </div>
      </div>
      <p role="status" :class="PALETTE_SR">{{ status }}</p>
      <ButtonBar :label="texts.paletteKeys" :form="ButtonBarForm.Row" :class="PALETTE_HINTS">
        <ButtonHint v-if="ordered.length">
          <Kbd>{{ texts.paletteEnter }}</Kbd><span>{{ texts.paletteOpen }}</span>
        </ButtonHint>
        <ButtonHint>
          <Kbd>{{ ESC }}</Kbd><span>{{ texts.close }}</span>
        </ButtonHint>
      </ButtonBar>
    </div>
    <ButtonBar
      v-if="tv"
      :label="texts.paletteKeys"
      :form="ButtonBarForm.Bar"
      on-scrim
      :class="PALETTE_TV_HINTS"
    >
      <ButtonHint v-if="ordered.length">
        <slot name="confirm-key"
          ><Kbd :shape="KbdShape.Face">{{ keys.confirm }}</Kbd></slot
        ><span>{{ texts.paletteOpen }}</span>
      </ButtonHint>
      <ButtonHint>
        <slot name="back-key"
          ><Kbd :shape="KbdShape.Face">{{ keys.back }}</Kbd></slot
        ><span>{{ texts.close }}</span>
      </ButtonHint>
    </ButtonBar>
  </div>
</template>
