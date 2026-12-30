<script setup lang="ts">
// «Schermi e immagine» in game (frames a06-1xx): what it changes holds for this game, written at
// once at its Game level (no changes «in prova»); each change says so with a Snackbar of 8 s whose
// «Annulla» puts back what it replaced (screensGame.ts `undoSteps`). Top down: the note, the
// screens' layout (DS and 3DS; on the phone with the touch layout placing the screens, the way to
// it instead), «Preset» (ScreenPicks), then the rows (screensGame.ts's keys), each with «Modificato
// · Ripristina» when the game has its own value.
import { computed, onMounted } from 'vue'
import { Rows2 } from '@lucide/vue'
import {
  emu,
  type GameInfo,
  type ScreenLayoutId,
  type ScreenStatus,
  type SettingKey,
  type SettingLevel,
  type SettingsSchema,
  type SettingsScope,
  type SettingValue,
} from '@/emu'
import { backendKey, useI18n, type MessageKey } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { isShown, lockReason, msg, platformIncludes } from '@/lib/settingsModel'
import { Button } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { QuickMenuRows } from '@/design-system/components/quick-menu'
import SettingRowView from '@/components/settings/SettingRow.vue'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import { cycleStartingAt, layoutCard } from './screenCards'
import {
  SCREENS_GAME_KEYS,
  SCREENS_UNDO_KEY,
  addToBatch,
  levelWords,
  undoSteps,
  type UndoBatch,
} from './screensGame'
import { pickChanges, screenPicks, type ScreenPickId } from './screenPicks'
import { useScopedRows } from './useScopedRows'
import { APPLIES_ON_REOPEN, FocusMark, openerMark } from './view'

const props = defineProps<{
  game: GameInfo
  schema: SettingsSchema | null
  screens: ScreenStatus | null
}>()
const emit = defineEmits<{ layout: [ScreenLayoutId]; touchEdit: [Event] }>()

const { t, te } = useI18n()
const failWith = useErrorSink()
const { notify } = useToasts()
const KEYS: readonly SettingKey[] = [...SCREENS_GAME_KEYS, 'screens.cycle']

let scope: SettingsScope | null = null
async function gameScope(): Promise<SettingsScope | null> {
  scope ??= await emu.settings.gameScope()
  return scope
}
const { rows, load } = useScopedRows(failWith, KEYS, gameScope)
const value = (key: SettingKey) => rows.value[key]?.value ?? null

const entries = computed(() => {
  const s = props.schema
  if (!s) return []
  return SCREENS_GAME_KEYS.map(key => s.entries.find(e => e.key === key)).filter(
    e =>
      !!e &&
      isShown(e, s) &&
      platformIncludes(e.platform, s.device) &&
      e.consoles.includes(props.game.consoleId),
  ) as NonNullable<SettingsSchema['entries'][number]>[]
})
const nameOf = (key: SettingKey) => t(backendKey(`settings.${key}.name`))

const dualScreen = computed(() => !!props.screens?.dualScreen)
const placedByTouch = computed(() => !!props.screens?.phonePlacement)
const layout = computed(() =>
  props.screens && dualScreen.value && !placedByTouch.value
    ? layoutCard({
        status: props.screens,
        row: rows.value['screens.cycle'],
        consoleName: t(`console.${props.game.consoleId}`),
        set: id => void setLayout(id),
      })
    : null,
)

/** Why a setting cannot change here: not on this page for this game, locked at the game's level
 * (`lockReason`: the effects on the Compatible method). */
function lockOf(key: SettingKey): MessageKey | null {
  const e = entries.value.find(x => x.key === key)
  if (!e || !props.schema) return 'settingsUi.lockedConsole'
  return lockReason(e, props.schema, 'game', props.game.consoleId)
}
/** The image size while the touch layout places the screens: it has no effect (SCHERMATE). */
const heldWhy = (key: SettingKey): MessageKey | null =>
  key === 'video.scale' && placedByTouch.value ? 'qm.layoutPhone.why' : null
const picks = computed(() => screenPicks({ value, locked: lockOf }))

/** The «Annulla» of the Snackbar shown, null with none (screensGame.ts `addToBatch`). */
let batch: UndoBatch | null = null
/** The Snackbar's end, shared by all of them: one that replaces another keeps the batch. */
const batchGone = () => (batch = null)

/** Writes `changes` for this game at once, then says so with «Annulla» (`layout`: the layout shown
 * before, when the change was the layout's). */
async function change(
  changes: [SettingKey, SettingValue][],
  said: string,
  layout?: ScreenLayoutId,
) {
  const at = await gameScope().catch(e => (failWith(e), null))
  if (!at) return
  const next = addToBatch(
    batch,
    rows.value,
    changes.map(([key]) => key),
    layout ?? null,
  )
  // Held before the writes, so a change made meanwhile adds to it.
  const previous = batch
  batch = next
  try {
    for (const [key, v] of changes) await emu.settings.set(key, at, v)
  } catch (e) {
    if (batch === next) batch = previous
    failWith(e)
    return
  }
  await load()
  notify(said, {
    key: SCREENS_UNDO_KEY,
    action: { label: t('toast.undo'), name: t('qm.undoChange'), run: () => void undo() },
    game: props.game.id,
    gone: batchGone,
  })
}
async function undo() {
  const taken = batch
  batch = null
  if (!taken) return
  // Asked of Rust directly: the Snackbar outlives the page, whose `emit` then does nothing.
  if (taken.layout) emu.screens.setLayout(taken.layout).catch(failWith)
  const at = await gameScope().catch(e => (failWith(e), null))
  if (!at) return
  try {
    for (const step of undoSteps(taken.before, taken.keys))
      if (step.value === null) await emu.settings.reset(step.key, at)
      else await emu.settings.set(step.key, at, step.value)
  } catch (e) {
    failWith(e)
  }
  await load()
}
/** A layout picked: shown at once, and kept as the one the game opens with (the cycle's first). */
function setLayout(id: ScreenLayoutId) {
  const shown = props.screens?.layout
  emit('layout', id)
  const cycle = value('screens.cycle')
  const name = t(msg.option('screens.cycle', id))
  return change(
    Array.isArray(cycle) ? [['screens.cycle', cycleStartingAt(cycle as string[], id)]] : [],
    t('qm.changedGame', { name }),
    shown,
  )
}
async function reset(key: SettingKey) {
  const at = await gameScope().catch(e => (failWith(e), null))
  if (!at) return
  try {
    await emu.settings.reset(key, at)
  } catch (e) {
    failWith(e)
  }
  await load()
}
function applyPick(id: ScreenPickId) {
  const name = t(`qm.picks.${id}`)
  return change(pickChanges(id, value), t('qm.appliedGame', { name }))
}
function setRow(key: SettingKey, v: SettingValue) {
  const option = `settings.${key}.option.${String(v)}`
  const name = te(option) ? t(backendKey(option)) : nameOf(key)
  return change([[key, v]], t('qm.changedGame', { name }))
}
/** The words of a level on a row (screensGame.ts `levelWords`). */
function levelName(l: SettingLevel): string {
  const w = levelWords(l, props.game.consoleId)
  return w.console ? t(w.key, { console: t(`console.${w.console}`) }) : t(w.key)
}
onMounted(load)
</script>

<template>
  <FieldNote>{{ t('qm.screensNote') }}</FieldNote>
  <template v-if="placedByTouch">
    <FieldNote>{{ t('qm.layoutPhone.why') }}</FieldNote>
    <Button :icon="Rows2" v-bind="openerMark('touch-edit')" @click="emit('touchEdit', $event)">{{
      t('qm.editLayout')
    }}</Button>
  </template>
  <ScreenCardView v-else-if="layout" :card="layout" />
  <ScreenPicks v-bind="{ [FocusMark.SubInitial]: '' }" :picks="picks" @pick="applyPick" />
  <QuickMenuRows v-if="schema">
    <SettingRowView
      v-for="e in entries"
      :key="e.key"
      :entry="e"
      :row="rows[e.key]"
      :schema="schema"
      level="game"
      :level-name="levelName"
      :scoped="false"
      :console="game.consoleId"
      :held="heldWhy(e.key)"
      :note="APPLIES_ON_REOPEN.includes(e.key) ? t('qm.reopen') : undefined"
      @set="v => setRow(e.key, v)"
      @reset="reset(e.key)"
    />
  </QuickMenuRows>
</template>
