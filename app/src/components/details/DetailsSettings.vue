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
//   under it «Come in «{console}»», or the game's own when it has one) and «Pressione ripetuta
//   (turbo)», not there yet («Prossimamente»).
//
// Controller / keyboard: the shell's nav scope; the Dialog has its own while open (B cancels).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArrowUpRight, Undo2 } from '@lucide/vue'
import type { LibraryGame, SettingKey } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SettingRow } from '@/design-system/components/setting-row'
import type { OverrideRow } from './gameOverrides'

const props = defineProps<{ game: LibraryGame; rows: OverrideRow[] }>()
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

const asking = ref(false)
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
      asking.value = false
      emit('resetAll')
    },
  },
])
</script>

<template>
  <div class="flex flex-col gap-(--d-block-gap)">
    <LabelledBlock
      :title="t('details.settings.title')"
      :note="t('details.settings.note', { console: consoleName })"
    >
      <template #link>
        <Link :placement="LinkPlacement.Standalone" :icon="ArrowUpRight" @click="emit('open')">
          {{ t('details.settings.openAll') }}
        </Link>
      </template>
      <template v-if="rows.length">
        <List>
          <SettingRow
            v-for="r in rows"
            :key="r.key"
            :title="r.name"
            :value="r.value"
            :origin="r.origin"
            :reset-to="r.level"
            @reset="emit('reset', r.key)"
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
    />
  </div>
</template>
