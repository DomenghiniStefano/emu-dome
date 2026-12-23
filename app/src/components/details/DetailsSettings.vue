<script setup lang="ts">
// Game details › «Impostazioni» (#120; Screens r03 L06 / L07). Two LabelledBlocks:
// - «Impostazioni del gioco» («Solo ciò che per questo gioco è diverso dai giochi {console}.»,
//   the Link «Apri tutte le impostazioni di questo gioco»: the Settings section at «Solo questo
//   gioco»): one SettingRow per setting the game has a value of its own for (the rows come from
//   GameDetails' useGameOverrides): its name, the game's value, the level above's («Per tutti i
//   giochi Game Boy Advance: Leggera») and the icon «Usa il valore di «…»» that resets it. None:
//   the compact EmptyState. «Ripristina tutte» stays under the rows (not in the frame), asked
//   first (Dialog, danger).
// - «Controlli»: «Rimappa i pulsanti» (a row that jumps to Settings, C02 at «Solo questo gioco»;
//   under it «Come in «{console}»», or the game's own when it has one), for a DS or 3DS game
//   «Tocco sullo schermo inferiore» with the value it gets (UX item 48, as L06 / L07 draw it; a
//   game with a value of its own has it in the list above instead, shown once), and
//   «Pressione ripetuta (turbo)», not there yet («Prossimamente»).
//
// Controller / keyboard: the shell's nav scope; the Dialog has its own while open (B cancels).
// A row reset goes once the settings are read again: the focus then goes to the next row's
// «Usa il valore di…» (the previous one's at the end; with no row left, «Apri tutte le
// impostazioni»). «Ripristina tutte» is sent once its Dialog has closed and given the focus back,
// so GameDetails can move it to «Salvataggi» (#120).
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight, Undo2 } from '@lucide/vue'
import type { LibraryGame, SettingKey } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SettingRow } from '@/design-system/components/setting-row'
import type { OverrideRow } from './gameOverrides'

const props = defineProps<{
  game: LibraryGame
  rows: OverrideRow[]
  /** A DS / 3DS game's pointer row (`pointerRow`): its name and the value it gets. */
  pointer?: { name: string; value: string } | null
}>()
const emit = defineEmits<{
  /** One row's «Usa il valore di «…»». */
  reset: [key: SettingKey]
  /** «Ripristina tutte», confirmed. */
  resetAll: []
  /** «Apri tutte le impostazioni di questo gioco». */
  open: []
  /** «Rimappa i pulsanti». */
  remap: []
}>()

const { t } = useI18n()
const consoleName = computed(() => t(`console.${props.game.console}`))
const remapRow = computed(() => props.rows.find(r => r.key === 'pad.remap'))

const root = ref<HTMLElement | null>(null)
/** The row being reset and the row the focus goes to once it is gone. */
let resetting: { key: SettingKey; near: SettingKey | null } | null = null
function reset(key: SettingKey) {
  const i = props.rows.findIndex(r => r.key === key)
  resetting = { key, near: props.rows[i + 1]?.key ?? props.rows[i - 1]?.key ?? null }
  emit('reset', key)
}
watch(
  () => props.rows,
  async rows => {
    const done = resetting
    if (!done || rows.some(r => r.key === done.key)) return
    resetting = null
    await nextTick()
    // Only a focus the gone row took with it: one the user moved elsewhere stays.
    const at = document.activeElement
    if (at && at !== document.body && at.isConnected) return
    const near = done.near
      ? root.value?.querySelector<HTMLElement>(`[data-setting="${done.near}"] button`)
      : null
    ;(near ?? root.value?.querySelector<HTMLElement>('[data-slot="ed-link"]'))?.focus()
  },
)

const asking = ref(false)
/** «Ripristina tutte» confirmed: sent once the Dialog is gone (`closed`). */
let confirmed = false
function closed() {
  if (!confirmed) return
  confirmed = false
  emit('resetAll')
}
const askActions = computed(() => [
  {
    label: t('details.settings.cancel'),
    emphasis: ButtonEmphasis.Medium,
    run: () => (asking.value = false),
  },
  {
    label: t('details.settings.resetAll'),
    icon: Undo2,
    emphasis: ButtonEmphasis.High,
    tone: ButtonTone.Danger,
    loses: true,
    run: () => {
      confirmed = true
      asking.value = false
    },
  },
])
</script>

<template>
  <div ref="root" class="flex flex-col gap-(--d-block-gap)">
    <LabelledBlock
      :title="t('details.settings.title')"
      :note="t('details.settings.note', { console: consoleName })"
    >
      <template #link>
        <Link :placement="LinkPlacement.Standalone" :icon="ChevronRight" @click="emit('open')">
          {{ t('details.settings.openAll') }}
        </Link>
      </template>
      <template v-if="rows.length">
        <List>
          <SettingRow
            v-for="r in rows"
            :key="r.key"
            :data-setting="r.key"
            :title="r.name"
            :value="r.value"
            :origin="r.origin"
            :reset-to="r.level"
            @reset="reset(r.key)"
          />
        </List>
        <Button
          class="self-start"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="Undo2"
          @click="asking = true"
        >
          {{ t('details.settings.resetAll') }}
        </Button>
      </template>
      <EmptyState
        v-else
        :shape="EmptyStateShape.Compact"
        :title="t('details.settings.emptyTitle')"
        :text="t('details.settings.emptyText')"
      />
    </LabelledBlock>

    <LabelledBlock :title="t('details.controls.title')">
      <List>
        <ListItem
          :title="t('controls.overview.remap')"
          :sub="remapRow?.value ?? t('settingsUi.sameAs', { level: consoleName })"
          :trail="ListItemTrail.Jump"
          :section="t('shell.settings')"
          @click="emit('remap')"
        />
        <SettingRow v-if="pointer" :title="pointer.name" :value="pointer.value" />
        <SettingRow :title="t('details.controls.turbo')" soon />
      </List>
    </LabelledBlock>

    <!-- «Ripristinare tutte le impostazioni di questo gioco?» -->
    <Dialog
      v-model:open="asking"
      :title="t('details.settings.resetAllTitle')"
      :text="t('details.settings.resetAllText', { title: game.title })"
      :tone="DialogTone.Danger"
      :icon="false"
      :actions="askActions"
      @closed="closed"
    />
  </div>
</template>
