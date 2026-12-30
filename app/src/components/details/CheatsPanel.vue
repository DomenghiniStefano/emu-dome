<script setup lang="ts">
// A game's cheats (#287): the game details' «Trucchi» tab (`titled`; package SCHERMATE.md «D12 ·
// Scheda Trucchi», a03-101 … a03-109, a03-201) and the quick menu's page (G18, «Trucchi in
// gioco»). Every change saves the whole list (the backend sends the enabled codes to the game at
// once if it is open) and shows what was saved. On a console whose emulator takes no cheats (the
// 3DS) the panel says why and offers nothing.
// - The tab: a LabelledBlock «Codici trucco» with no title shown, its sentence on top; the warning
//   (`ed-note--warning`); one CheatItem per code (its name, «N righe», the Switch, «…»: Modifica ·
//   Elimina, Start in TV); «Aggiungi un codice» at the head's end on the desktop, under the list
//   on the phone and in TV; «Importa un file .cht» under the list (not in the frames, kept). None:
//   the compact EmptyState `ed-illo--cheats` with «Aggiungi un codice» (and the import, Low).
//   «Aggiungi un codice» and «Modifica» open the same Dialog: on the phone full screen
//   (× «Annulla», «Aggiungi» / «Salva» in its head), elsewhere the window with «Annulla» ·
//   «Aggiungi»; fields Nome, Codice (multi-line, monospace), Formato (the console's, asked
//   to the backend); the confirmation unavailable until there is a code. A line that is not of the
//   format (the backend's check) is said under Codice once the field is left or the confirmation
//   pressed, and nothing is saved.
// - In game: the warning, the codes with their Switch only (no «…», no add), a line saying where
//   they are added; none: the small EmptyState.
//
// Controller / keyboard: the shell's (or the quick menu's) nav scope; the switches take A, the
// Menu and the Dialog their own scope. A deleted code leaves the focus on the code now in its
// place (the previous one at the end; with none left, «Aggiungi un codice»).
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Ellipsis, FileUp, Pencil, Plus, Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { emu, type Cheat, type CheatFormat, type CheatProblem, type GameId } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { library } from '@/lib/library'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog, DialogForm } from '@/design-system/components/dialog'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { Field } from '@/design-system/components/field'
import { Input, TextArea } from '@/design-system/components/input'
import { LabelledBlock, Note } from '@/design-system/components/labelled-block'
import { CheatItem, List } from '@/design-system/components/list'
import { Menu, MenuItem, MenuItemTone } from '@/design-system/components/menu'
import { Select } from '@/design-system/components/select'
import { Text, TextTone } from '@/design-system/components/text'
import {
  added,
  cheatTitle,
  codeLines,
  edited,
  FORMAT_KIND,
  FORMAT_NAME,
  hasCode,
  namedFormat,
  normalizedCode,
  PROBLEM_TEXT,
  removed,
  restored,
  switched,
} from './cheatList'
import { tvCheatAt } from './tvSlotAt'
import { useCheatSaves } from './useCheatSaves'

const props = defineProps<{
  gameId: GameId
  /** The game details' tab; without it, the quick menu's page (switches only). */
  titled?: boolean
}>()

const { t } = useI18n()
const failWith = useErrorSink()
const toasts = useToasts()
const { touchDensity } = useDeviceLayout()
/** «Aggiungi un codice» at the block head's end on the desktop (a03-104), under the list on the
 * phone and in TV (a03-101, a03-107). */
const addInHead = computed(() => !touchDensity.value && !uiMode.tv)

const supported = ref(true)
const list = ref<Cheat[] | null>(null)
/** What the console's codes can be written as, the first for a new one. */
const formats = ref<CheatFormat[]>([])
/** The action under way: its button shows it is working. */
const busy = ref<'save' | 'import' | null>(null)

async function load() {
  const id = props.gameId
  try {
    const got = await emu.cheats.get(id)
    // Rule 7: the details show another game now.
    if (props.gameId !== id) return
    supported.value = got.supported
    formats.value = got.formats
    list.value = got.cheats
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
watch(() => props.gameId, load)
onMounted(load)

/** Each change shown at once and saved in order (useCheatSaves.ts). */
const { save } = useCheatSaves({
  gameId: () => props.gameId,
  list,
  onError: failWith,
  reload: load,
})

/** Under a code's name: its format and how many lines it has. */
const lines = (c: Cheat) => {
  const n = codeLines(c.code)
  const count = t('details.cheats.lines', { n }, n)
  const format = namedFormat(c, formats.value)
  return format ? `${t(FORMAT_NAME[format])} · ${count}` : count
}

// `save` reports its own failure (`failWith`): what it resolves is not needed here.
const toggle = (index: number, on: boolean) =>
  list.value && void save(switched(list.value, index, on))
/** «Elimina»: deletes a code at once (the frames draw no confirmation) and says so once it is
 * saved, with «Annulla» on the Snackbar (8 s) that puts that code back. A failure says itself
 * through `save`. */
async function remove(index: number) {
  if (!list.value) return
  const id = props.gameId
  const cheat = list.value[index]!
  const gone = cheatTitle(cheat)
  const saved = save(removed(list.value, index))
  void nextTick(() => keepFocus(index))
  if (!(await saved)) return
  toasts.notify(t('details.cheats.removedToast'), {
    action: {
      label: t('details.cheats.undo'),
      name: t('details.cheats.undoName', { name: gone }),
      run: () => void undoRemove(id, cheat, index),
    },
  })
}
/** «Annulla» of a delete: the code back into the list as it is now (what changed since stays).
 * The Snackbar can outlive the panel (the tab or the details closed), so with no panel showing
 * that game the list is read from the backend and saved there. */
async function undoRemove(id: GameId, cheat: Cheat, index: number) {
  try {
    if (mounted && props.gameId === id && list.value) {
      if (!(await save(restored(list.value, cheat, index)))) return
    } else {
      const now = await emu.cheats.get(id)
      await emu.cheats.set(id, restored(now.cheats, cheat, index))
    }
    toasts.notify(t('details.cheats.restoredToast'))
  } catch (e) {
    failWith(e)
  }
}
let mounted = true
onUnmounted(() => (mounted = false))

const root = ref<HTMLElement | null>(null)
// TV's keys' bar on a cheat's switch: A turns it on or off, X opens its actions.
function trackFocus(e: FocusEvent) {
  const el = e.target instanceof Element ? e.target : null
  tvCheatAt.value = !!props.titled && !!el?.closest('[data-slot="ed-item__switch"]')
}
onUnmounted(() => (tvCheatAt.value = false))
/** A focus the deleted code took with it goes to the code now in its place (the previous one at
 * the end); with none left, to «Aggiungi un codice». */
function keepFocus(index: number) {
  const at = document.activeElement
  if (at && at !== document.body && at.isConnected) return
  const rows = root.value?.querySelectorAll<HTMLElement>('[data-item="cheat"]') ?? []
  const row = rows[Math.min(index, rows.length - 1)]
  ;(
    row?.querySelector<HTMLElement>('[role="switch"]') ??
    root.value?.querySelector<HTMLElement>('[data-cheat-add]')
  )?.focus()
}

// ---- «…» (Start, a right click) ----
const menuAt = ref<number | null>(null)
function openMenu(e: Event, index: number) {
  if (!props.titled) return
  e.preventDefault()
  menuAt.value = index
}

// ---- «Aggiungi un codice» / «Modifica il codice» ----
/** The code being edited, `new` for a new one, null while the Dialog is closed. */
const editing = ref<number | 'new' | null>(null)
const name = ref('')
const code = ref('')
/** The «Formato» chosen. */
const format = ref<CheatFormat>('auto')
const dialogOpen = computed({
  get: () => editing.value !== null,
  set: open => {
    if (!open) editing.value = null
  },
})
/** Where the focus goes when the Dialog closes and its opener is gone (the first code added from
 * the empty state, whose button went with it): the code edited, else the last one. */
let refocus = 0
function openAdd() {
  name.value = ''
  code.value = ''
  format.value = formats.value[0] ?? 'auto'
  resetCheck()
  refocus = list.value?.length ?? 0
  editing.value = 'new'
}
function openEdit(index: number) {
  const c = list.value?.[index]
  if (!c) return
  name.value = c.name
  code.value = c.code
  format.value = shownFormat(c)
  resetCheck()
  refocus = index
  editing.value = index
}

/** What «Formato» shows for a stored code: its own, else the console's first. */
const shownFormat = (c: Cheat) =>
  formats.value.includes(c.format) ? c.format : (formats.value[0] ?? 'auto')
/** The code being edited, when its text and «Formato» are as they were: it is not checked again
 * (an imported or older code keeps its name editable) and keeps its stored format. */
function untouched(): Cheat | undefined {
  const at = editing.value
  const c = typeof at === 'number' ? list.value?.[at] : undefined
  const same =
    c && normalizedCode(c.code) === normalizedCode(code.value) && shownFormat(c) === format.value
  return same ? c : undefined
}

// ---- the check of what is typed ----
const problems = ref<CheatProblem[]>([])
/** The problems are said: the code field was left, or the confirmation pressed. */
const checking = ref(false)
/** The last check asked: an older answer is dropped (rule 7). */
let asked = 0
function resetCheck() {
  asked++
  problems.value = []
  checking.value = false
}
/** Asks the backend; true when the code, still the one asked about, can be saved. */
async function check(): Promise<boolean> {
  const n = ++asked
  if (untouched()) {
    problems.value = []
    return true
  }
  try {
    const got = await emu.cheats.check(props.gameId, format.value, code.value)
    if (n !== asked) return false
    problems.value = got
    return got.length === 0
  } catch (e) {
    failWith(e)
    return false
  }
}
function leftCode() {
  if (!hasCode(code.value)) return
  checking.value = true
  void check()
}
// Once said, the problems follow what is typed, so a fixed line clears.
watch([code, format], () => {
  if (checking.value) void check()
})
const problem = computed(() => {
  const p = checking.value ? problems.value[0] : undefined
  return p && t(PROBLEM_TEXT[p.reason], { line: p.line, kind: t(FORMAT_KIND[format.value]) })
})

const canSave = computed(() => hasCode(code.value) && busy.value === null)
async function submit() {
  const at = editing.value
  if (!list.value || at === null || !canSave.value) return
  busy.value = 'save'
  checking.value = true
  // Not saved with a malformed line, nor if the Dialog was closed meanwhile.
  if (!(await check()) || editing.value !== at) {
    busy.value = null
    return
  }
  const next =
    at === 'new'
      ? added(list.value, name.value, code.value, format.value)
      : edited(list.value, at, name.value, code.value, untouched()?.format ?? format.value)
  if (await save(next)) {
    editing.value = null
    toasts.notify(t(at === 'new' ? 'details.cheats.addedToast' : 'details.cheats.editedToast'))
  }
  busy.value = null
}

const game = computed(() => library.games.find(g => g.id === props.gameId))
const dialogMeta = computed(() =>
  game.value
    ? t('details.cheats.dialogMeta', {
        title: game.value.title,
        console: t(`console.${game.value.console}`),
      })
    : undefined,
)
/** «Annulla», then the confirmation; in TV the other way round (a03-109). */
const dialogActions = computed(() => {
  const actions = dialogButtons()
  return uiMode.tv ? actions.reverse() : actions
})
const dialogButtons = () => [
  {
    label: t('details.cheats.cancel'),
    emphasis: ButtonEmphasis.Medium,
    run: () => (editing.value = null),
  },
  {
    label: t(editing.value === 'new' ? 'details.cheats.add' : 'details.cheats.save'),
    emphasis: ButtonEmphasis.High,
    disabled: !hasCode(code.value),
    busy: busy.value === 'save',
    run: () => void submit(),
  },
]
const formatOptions = computed(() =>
  formats.value.map(value => ({ value, label: t(FORMAT_NAME[value]) })),
)

async function importFile() {
  const id = props.gameId
  const before = list.value?.length ?? 0
  busy.value = 'import'
  try {
    const got = await emu.cheats.import(id)
    if (got && props.gameId === id) {
      list.value = got
      const n = got.length - before
      toasts.notify(t('details.cheats.imported', { n }, n))
      // From the empty state the import's own button is gone: the first code imported takes it.
      await nextTick()
      keepFocus(before)
    }
  } catch (e) {
    if (props.gameId === id) failWith(e)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-(--d-block-gap)"
    @focusin="trackFocus"
    @focusout="tvCheatAt = false"
  >
    <Text v-if="!supported" :tone="TextTone.Muted">{{ t('details.cheats.unsupported') }}</Text>
    <template v-else-if="list">
      <LabelledBlock
        v-if="list.length"
        :title="t('details.cheats.blockTitle')"
        hide-title
        :note="titled ? t('details.cheats.lead') : undefined"
      >
        <Note warning>{{ t('details.cheats.warning') }}</Note>
        <List>
          <CheatItem
            v-for="(c, i) in list"
            :key="i"
            :title="cheatTitle(c)"
            :sub="lines(c)"
            :model-value="c.enabled"
            :no-more="!titled"
            @update:model-value="(on: boolean) => toggle(i, on)"
            @contextmenu="(e: Event) => openMenu(e, i)"
            @navstart="(e: Event) => openMenu(e, i)"
          >
            <template #more="{ label }">
              <Menu
                :open="menuAt === i"
                :label="t('details.cheats.menu', { name: cheatTitle(c) })"
                :title="cheatTitle(c)"
                :meta="lines(c)"
                @update:open="(open: boolean) => (menuAt = open ? i : null)"
              >
                <template #trigger>
                  <!-- no-action: the Menu's trigger, it opens the Menu on its click -->
                  <Button
                    :emphasis="ButtonEmphasis.Low"
                    :size="ButtonSize.Small"
                    :icon="Ellipsis"
                    :label="label"
                  />
                </template>
                <MenuItem :icon="Pencil" @select="openEdit(i)">{{
                  t('details.cheats.edit')
                }}</MenuItem>
                <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="remove(i)">{{
                  t('details.cheats.delete')
                }}</MenuItem>
              </Menu>
            </template>
          </CheatItem>
        </List>
        <Text v-if="!titled" :tone="TextTone.Muted">{{ t('details.cheats.inGameFoot') }}</Text>
        <template v-if="titled && addInHead" #actions>
          <Button
            :size="ButtonSize.Small"
            :icon="Plus"
            aria-haspopup="dialog"
            data-cheat-add
            @click="openAdd"
          >
            {{ t('details.cheats.addCode') }}
          </Button>
        </template>
      </LabelledBlock>
      <EmptyState
        v-else
        :shape="EmptyStateShape.Compact"
        :illo="IlloScene.Cheats"
        :illo-size="titled ? undefined : IlloSize.Small"
        :title="t(titled ? 'details.cheats.emptyTitle' : 'details.cheats.inGameEmpty')"
        :text="titled ? t('details.cheats.lead') : undefined"
      >
        <template v-if="titled" #actions>
          <Button :icon="Plus" aria-haspopup="dialog" data-cheat-add @click="openAdd">
            {{ t('details.cheats.addCode') }}
          </Button>
          <Button
            :emphasis="ButtonEmphasis.Low"
            :icon="FileUp"
            :disabled="busy !== null"
            :busy="busy === 'import'"
            @click="importFile"
          >
            {{ t('details.cheats.import') }}
          </Button>
        </template>
      </EmptyState>

      <div v-if="titled && list.length" class="flex flex-wrap gap-2">
        <Button
          v-if="!addInHead"
          :size="ButtonSize.Small"
          :icon="Plus"
          aria-haspopup="dialog"
          data-cheat-add
          @click="openAdd"
        >
          {{ t('details.cheats.addCode') }}
        </Button>
        <Button
          :emphasis="addInHead ? ButtonEmphasis.Medium : ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="FileUp"
          :disabled="busy !== null"
          :busy="busy === 'import'"
          @click="importFile"
        >
          {{ t('details.cheats.import') }}
        </Button>
      </div>
    </template>
    <!-- Not read (yet, or the read failed and said so): the tab keeps its sentence. -->
    <Text v-else-if="titled" :tone="TextTone.Muted">{{ t('details.cheats.lead') }}</Text>

    <Dialog
      v-if="titled"
      v-model:open="dialogOpen"
      :title="t(editing === 'new' ? 'details.cheats.addCode' : 'details.cheats.editTitle')"
      :meta="dialogMeta"
      :form="touchDensity ? DialogForm.Fullscreen : DialogForm.Sheet"
      :actions="dialogActions"
      :note="hasCode(code) ? undefined : t('details.cheats.whyNoCode')"
      @closed="keepFocus(refocus)"
    >
      <Field v-slot="{ id }" :label="t('details.cheats.name')">
        <Input :id="id" v-model="name" :placeholder="t('details.cheats.namePlaceholder')" />
      </Field>
      <Field
        v-slot="{ id, describedby, invalid }"
        :label="t('details.cheats.codeLabel')"
        :help="t('details.cheats.codeHelp')"
        :error="problem"
      >
        <TextArea
          :id="id"
          v-model="code"
          code
          :rows="4"
          :placeholder="t('details.cheats.codePlaceholder')"
          spellcheck="false"
          autocapitalize="characters"
          :aria-describedby="describedby"
          :invalid="invalid"
          @focusout="leftCode"
        />
      </Field>
      <Field
        v-slot="{ labelId }"
        :label="t('details.cheats.format')"
        :help="t('details.cheats.formatWhy')"
      >
        <Select
          :model-value="format"
          :options="formatOptions"
          :labelledby="labelId"
          @update:model-value="(value: string) => (format = value as CheatFormat)"
        />
      </Field>
    </Dialog>
  </div>
</template>
