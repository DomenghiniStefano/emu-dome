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
import { backendKey, useI18n } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { isShown, platformIncludes } from '@/lib/settingsModel'
import { Button } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { QuickMenuRows } from '@/design-system/components/quick-menu'
import SettingRowView from '@/components/settings/SettingRow.vue'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import { cycleStartingAt, layoutCard } from './screenCards'
import { SCREENS_GAME_KEYS, levelWords, undoSteps } from './screensGame'
import { pickChanges, screenPicks, type ScreenPickId } from './screenPicks'
import { useScopedRows } from './useScopedRows'
import { FocusMark, openerMark } from './view'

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
        set: id => {
          emit('layout', id)
          const cycle = value('screens.cycle')
          if (Array.isArray(cycle)) void change([['screens.cycle', cycleStartingAt(cycle, id)]])
        },
      })
    : null,
)

const picks = computed(() =>
  screenPicks({
    value,
    locked: key => !entries.value.some(e => e.key === key),
  }),
)

/** Writes `changes` for this game at once, then offers to put back what they replaced. */
async function change(changes: [SettingKey, SettingValue][], said?: string) {
  const at = await gameScope().catch(e => (failWith(e), null))
  if (!at) return
  const before = { ...rows.value }
  try {
    for (const [key, v] of changes) await emu.settings.set(key, at, v)
  } catch (e) {
    failWith(e)
    return
  }
  await load()
  if (!said) return
  const keys = changes.map(([key]) => key)
  notify(said, {
    action: {
      label: t('toast.undo'),
      name: t('qm.undoChange'),
      run: () => void undo(before, keys),
    },
    game: props.game.id,
  })
}
async function undo(before: typeof rows.value, keys: SettingKey[]) {
  const at = await gameScope().catch(e => (failWith(e), null))
  if (!at) return
  try {
    for (const step of undoSteps(before, keys))
      if (step.value === null) await emu.settings.reset(step.key, at)
      else await emu.settings.set(step.key, at, step.value)
  } catch (e) {
    failWith(e)
  }
  await load()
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
  <template v-if="dualScreen && placedByTouch">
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
      @set="v => setRow(e.key, v)"
      @reset="reset(e.key)"
    />
  </QuickMenuRows>
</template>
