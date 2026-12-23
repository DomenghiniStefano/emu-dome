// The settings a game has a value of its own for (#120), as the details read them: the tab
// «Impostazioni · n» exists only while there is one. Read when the details open, again when they
// show another game, and at every settings change (here, in Settings, from the quick menu's «Salva
// per questo gioco»): a value set or reset at any level may change what the game gets without
// its own («Senza: …»). Resetting one or all of them reads them again. For a DS or 3DS game it reads
// too the value its pointer setting resolves to, for «Controlli»'s row (UX item 48), in a read of
// its own: a failure there is reported and leaves the row out, the game's own values still show.
import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type GameOverride,
  type LibraryGame,
  type SettingKey,
  type SettingsSchema,
  type SettingValue,
} from '@/emu'
import { EVERY_SETTING, useSettingsChanged } from '@/composables/useSettingsChanged'
import { useErrorSink } from '@/composables/useToasts'
import { gameScopeOf } from '@/lib/gameDetails'
import { latest } from '@/lib/latest'
import { loadSchema } from '@/lib/settingsModel'
import { overrideRows, POINTER_KEY, pointerConsole, pointerRow } from './gameOverrides'

export function useGameOverrides(game: Ref<LibraryGame | null>) {
  const { t, te } = useI18n()
  const failWith = useErrorSink()

  const schema = ref<SettingsSchema | null>(null)
  const overrides = ref<GameOverride[]>([])
  /** The first read for this game answered. */
  const loaded = ref(false)
  const consoleName = computed(() => (game.value ? t(`console.${game.value.console}`) : ''))
  const rows = computed(() =>
    overrideRows(overrides.value, schema.value, { t, te }, consoleName.value),
  )
  /** A DS / 3DS game's value of the pointer setting (`pad.pointer`), as its page resolves it. */
  const pointerValue = ref<SettingValue | null>(null)
  /** Its read failed (reported): the row is left out. */
  const pointerFailed = ref(false)
  /** The pointer row of «Controlli» (UX item 48) for a DS or 3DS game. Shown once: a game with a
   * value of its own has it in its own list above (with where it differs and its reset). */
  const pointer = computed(() =>
    game.value &&
    pointerConsole(game.value.console) &&
    !pointerFailed.value &&
    !overrides.value.some(o => o.key === POINTER_KEY)
      ? pointerRow(pointerValue.value, schema.value, { t, te })
      : null,
  )

  // Rule 7: only the newest read counts (another game, a newer change).
  const reads = latest()
  async function load() {
    const g = game.value
    const fresh = reads.next()
    if (!g) return
    let s: SettingsSchema
    try {
      s = schema.value ??= await loadSchema()
      const found = await emu.settings.gameOverrides(gameScopeOf(g))
      if (!fresh()) return
      overrides.value = found
      loaded.value = true
    } catch (e) {
      if (fresh()) failWith(e)
      return
    }
    const page = s.entries.find(e => e.key === POINTER_KEY)?.page
    if (!pointerConsole(g.console) || !page) return
    try {
      const rows = await emu.settings.page(page, gameScopeOf(g))
      if (!fresh()) return
      pointerValue.value = rows.find(r => r.key === POINTER_KEY)?.value ?? null
      pointerFailed.value = false
    } catch (e) {
      if (!fresh()) return
      pointerFailed.value = true
      failWith(e)
    }
  }

  watch(
    () => game.value?.id,
    () => {
      overrides.value = []
      pointerValue.value = null
      pointerFailed.value = false
      loaded.value = false
      void load()
    },
  )
  onMounted(() => void load())
  useSettingsChanged(EVERY_SETTING, () => void load())

  /** One row's «Ripristina»: the change event reads the list again. */
  async function reset(key: SettingKey) {
    const g = game.value
    if (!g) return
    try {
      await emu.settings.reset(key, gameScopeOf(g))
    } catch (e) {
      failWith(e)
    }
  }

  /** «Ripristina tutte», once confirmed: one write for every value of the game. */
  async function resetAll() {
    const g = game.value
    if (!g) return
    try {
      await emu.settings.resetGame(gameScopeOf(g))
    } catch (e) {
      failWith(e)
    }
    await load()
  }

  return { rows, pointer, loaded, consoleName, reset, resetAll }
}
