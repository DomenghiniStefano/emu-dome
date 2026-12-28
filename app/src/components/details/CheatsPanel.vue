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
//   «Aggiungi»; fields Nome, Codice (multi-line, monospace), Formato (only «Automatico» for now,
//   disabled with its reason); the confirmation unavailable until there is a code.
// - In game: the warning, the codes with their Switch only (no «…», no add), a line saying where
//   they are added; none: the small EmptyState.
//
// Controller / keyboard: the shell's (or the quick menu's) nav scope; the switches take A, the
// Menu and the Dialog their own scope. A deleted code leaves the focus on the code now in its
// place (the previous one at the end; with none left, «Aggiungi un codice»).
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Ellipsis, FileUp, Pencil, Plus, Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { emu, type Cheat, type GameId } from '@/emu'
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
import { added, cheatTitle, codeLines, edited, hasCode, removed, switched } from './cheatList'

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
/** The action under way: its button shows it is working. */
const busy = ref<'save' | 'import' | null>(null)

async function load() {
  const id = props.gameId
  try {
    const got = await emu.cheats.get(id)
    // Rule 7: the details show another game now.
    if (props.gameId !== id) return
    supported.value = got.supported
    list.value = got.cheats
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
watch(() => props.gameId, load)
onMounted(load)

/** The saves go to the backend one after another; the last one's answer is what the list shows. */
let tail: Promise<unknown> = Promise.resolve()
let queued = 0

/**
 * Saves `next` as the game's cheats; true when saved. The list shows `next` at once (so a second
 * press starts from it) and, when the last save is done, what the backend kept; after a failure,
 * what the backend has.
 */
async function save(next: Cheat[]): Promise<boolean> {
  const id = props.gameId
  list.value = next
  queued++
  const run = tail.then(() => emu.cheats.set(id, next))
  // A failed save does not stop the ones after it; its error is reported below.
  tail = run.catch(() => undefined)
  try {
    const saved = await run
    queued--
    if (props.gameId === id && queued === 0) list.value = saved
    return true
  } catch (e) {
    queued--
    if (props.gameId === id) {
      failWith(e)
      if (queued === 0) await load()
    }
    return false
  }
}

const lines = (c: Cheat) => {
  const n = codeLines(c.code)
  return t('details.cheats.lines', { n }, n)
}

// `save` reports its own failure (`failWith`): what it resolves is not needed here.
const toggle = (index: number, on: boolean) =>
  list.value && void save(switched(list.value, index, on))
/** «Elimina»: deletes a code at once (the frames draw no confirmation) and says so once it is
 * saved, with «Annulla» on the Snackbar (8 s) that puts the list back as it was. A failure says
 * itself through `save`. */
async function remove(index: number) {
  if (!list.value) return
  const before = list.value
  const id = props.gameId
  const gone = cheatTitle(before[index]!)
  const saved = save(removed(before, index))
  void nextTick(() => keepFocus(index))
  if (!(await saved)) return
  toasts.notify(t('details.cheats.removedToast'), {
    action: {
      label: t('details.cheats.undo'),
      name: t('details.cheats.undoName', { name: gone }),
      run: () => void undoRemove(id, before),
    },
  })
}
/** «Annulla» of a delete: the list as it was, saved again. The Snackbar can outlive the panel (the
 * tab or the details closed), so with no panel showing that game it goes to the backend itself. */
async function undoRemove(id: GameId, before: Cheat[]) {
  const shown = mounted && props.gameId === id
  try {
    if (shown) {
      if (!(await save(before))) return
    } else {
      await emu.cheats.set(id, before)
    }
    toasts.notify(t('details.cheats.restoredToast'))
  } catch (e) {
    failWith(e)
  }
}
let mounted = true
onUnmounted(() => (mounted = false))

const root = ref<HTMLElement | null>(null)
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

// ---- «…» (Start in TV) ----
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
  refocus = list.value?.length ?? 0
  editing.value = 'new'
}
function openEdit(index: number) {
  const c = list.value?.[index]
  if (!c) return
  name.value = c.name
  code.value = c.code
  refocus = index
  editing.value = index
}

const canSave = computed(() => hasCode(code.value) && busy.value === null)
async function submit() {
  const at = editing.value
  if (!list.value || at === null || !canSave.value) return
  busy.value = 'save'
  const next =
    at === 'new'
      ? added(list.value, name.value, code.value)
      : edited(list.value, at, name.value, code.value)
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
const dialogActions = computed(() => [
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
])
const FORMAT_AUTO = 'auto'
const formats = computed(() => [{ value: FORMAT_AUTO, label: t('details.cheats.formatAuto') }])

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
  <div ref="root" class="flex flex-col gap-(--d-block-gap)">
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
        v-slot="{ id, describedby }"
        :label="t('details.cheats.codeLabel')"
        :help="t('details.cheats.codeHelp')"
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
        />
      </Field>
      <Field
        v-slot="{ labelId }"
        :label="t('details.cheats.format')"
        :help="t('details.cheats.formatWhy')"
      >
        <Select :model-value="FORMAT_AUTO" :options="formats" :labelledby="labelId" disabled />
      </Field>
    </Dialog>
  </div>
</template>
