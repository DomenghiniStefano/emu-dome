// The settings a game has a value of its own for (#120), as the details read them: the tab
// «Impostazioni · n» exists only while there is one. Read when the details open, again when they
// show another game, and at every settings change (here, in Settings, from the quick menu's «Salva
// per questo gioco»): a value set or reset at any level may change what the game gets without
// its own («Senza: …»). Resetting one or all of them reads them again. For a DS game it reads too
// the value its pointer setting resolves to, for «Controlli»'s fixed row.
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
import { overrideRows, POINTER_KEY, pointerRow } from './gameOverrides'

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
  /** A DS game's value of the pointer setting (`pad.pointer`), as its page resolves it. */
  const pointerValue = ref<SettingValue | null>(null)
  /** The DS pointer row of «Controlli» (UX item 48): always there for a DS game. */
  const pointer = computed(() =>
    game.value?.console === 'nds' ? pointerRow(pointerValue.value, schema.value, { t, te }) : null,
  )

  // Rule 7: only the newest read counts (another game, a newer change).
  const reads = latest()
  async function load() {
    const g = game.value
    const fresh = reads.next()
    if (!g) return
    try {
      schema.value ??= await loadSchema()
      const found = await emu.settings.gameOverrides(gameScopeOf(g))
      const page = schema.value.entries.find(e => e.key === POINTER_KEY)?.page
      const pointerRead =
        g.console === 'nds' && page
          ? (await emu.settings.page(page, gameScopeOf(g))).find(r => r.key === POINTER_KEY)
          : undefined
      if (!fresh()) return
      overrides.value = found
      pointerValue.value = pointerRead?.value ?? null
      loaded.value = true
    } catch (e) {
      if (fresh()) failWith(e)
    }
  }

  watch(
    () => game.value?.id,
    () => {
      overrides.value = []
      pointerValue.value = null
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
