<script setup lang="ts">
// Game details › «Impostazioni» (#120; package SCHERMATE.md «L06 / L07 · Scheda Impostazioni»,
// a03-003 … a03-007). Two LabelledBlocks:
// - «Impostazioni di questo gioco» (its note, the Link «Apri tutte le impostazioni di questo
//   gioco»: the Settings section at the game's level): one SettingRow per setting the game has a
//   value of its own for (the rows come from GameDetails' useGameOverrides), named as in Settings:
//   the game's value, the level above's («Per tutti i giochi GBA: Leggera») and «Usa il valore di
//   «…»» that resets it. The whole row opens the setting's page at the game's level (`go`,
//   `ed-setting--go`, › at the top right). None: the compact EmptyState with `ed-illo--settings`
//   small. «Ripristina tutte» stays under the rows (not in the frames, kept), asked first.
// - «Controlli» at the end (the old «Controlli» tab, its turbo row gone): «Rimappa i pulsanti» ›
//   (C02 at the game's level; under it «Come gli altri giochi {console}», or the game's own), on
//   the phone «Controlli touch» › (Settings › Controlli touch with its editor, the console chosen
//   there: the touch layouts are the console's, «Uguali per tutti i giochi {console}»), and for a
//   DS or 3DS game «Tocco sullo schermo inferiore» with the value it gets. The phone names the
//   console short («GBA»), the desktop and TV in full.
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
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SettingRow } from '@/design-system/components/setting-row'
import { useShellJump } from '@/components/shell/useShellJump'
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
  /** «Apri tutte le impostazioni di questo gioco» (no key), or one row's page (its key). */
  open: [key?: SettingKey]
  /** «Rimappa i pulsanti». */
  remap: []
}>()

const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
const jump = useShellJump()
const consoleName = computed(() =>
  t(touchDensity.value ? `consoleShort.${props.game.console}` : `console.${props.game.console}`),
)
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
    <LabelledBlock :title="t('details.settings.title')" :note="t('details.settings.note')">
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
            :go="r.page"
            @reset="reset(r.key)"
            @go="emit('open', r.key)"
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
        :illo="IlloScene.Settings"
        :illo-size="IlloSize.Small"
        :title="t('details.settings.emptyTitle')"
        :text="t('details.settings.emptyText', { console: consoleName })"
      />
    </LabelledBlock>

    <LabelledBlock :title="t('details.controls.title')">
      <List>
        <ListItem
          :title="t('controls.overview.remap')"
          :sub="remapRow?.value ?? t('details.controls.remapSame', { console: consoleName })"
          :trail="ListItemTrail.Page"
          @click="emit('remap')"
        />
        <ListItem
          v-if="touchDensity"
          :title="t('details.controls.touch')"
          :sub="t('details.controls.touchSame', { console: consoleName })"
          :trail="ListItemTrail.Page"
          :disabled="!jump"
          @click="jump?.('touchEditor')"
        />
        <SettingRow v-if="pointer" :title="pointer.name" :value="pointer.value" />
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
