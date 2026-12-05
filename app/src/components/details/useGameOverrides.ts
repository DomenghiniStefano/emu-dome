// The settings a game has a value of its own for (#120), as the details read them: the tab
// «Impostazioni · n» exists only while there is one. Read when the details open, again when they
// show another game, and at every settings change (here, in Settings, from the quick menu's «Salva
// per questo gioco»): a value set or reset at any level may change what the game gets without
// its own («Senza: …»). Resetting one or all of them reads them again.
import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type GameOverride,
  type LibraryGame,
  type SettingKey,
  type SettingsSchema,
} from '@/emu'
import { EVERY_SETTING, useSettingsChanged } from '@/composables/useSettingsChanged'
import { useErrorSink } from '@/composables/useToasts'
import { gameScopeOf } from '@/lib/gameDetails'
import { latest } from '@/lib/latest'
import { loadSchema } from '@/lib/settingsModel'
import { overrideRows } from './gameOverrides'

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

  // Rule 7: only the newest read counts (another game, a newer change).
  const reads = latest()
  async function load() {
    const g = game.value
    const fresh = reads.next()
    if (!g) return
    try {
      schema.value ??= await loadSchema()
      const found = await emu.settings.gameOverrides(gameScopeOf(g))
      if (!fresh()) return
      overrides.value = found
      loaded.value = true
    } catch (e) {
      if (fresh()) failWith(e)
    }
  }

  watch(
    () => game.value?.id,
    () => {
      overrides.value = []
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

  return { rows, loaded, consoleName, reset, resetAll }
}
