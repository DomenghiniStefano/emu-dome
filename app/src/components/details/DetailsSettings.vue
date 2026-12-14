<script setup lang="ts">
// Game details › «Impostazioni · n» (#120), shown only while the game has settings of its own
// (the rows come from GameDetails' useGameOverrides, which also counts them for the tab): a lead
// saying they hold for this game only, one OverrideRow each (the game's value, «Senza: …» what it
// gets without it, «Ripristina»), then «Cambia altre impostazioni» (the Settings section at «Solo
// questo gioco») and «Ripristina tutte», asked first (FlowDialog). Per-game controls
// (`pad.remap`, `pad.pointer`…) are rows like any other.
//
// Controller / keyboard: the shell's nav scope; the dialog has its own while open (B cancels).
import { nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SlidersHorizontal, Undo2 } from '@lucide/vue'
import type { LibraryGame, SettingKey } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogTone } from '@/design-system-legacy/components/dialog'
import FlowDialog from '@/components/game/FlowDialog.vue'
import DetailsAction from './DetailsAction.vue'
import DetailsCard from './DetailsCard.vue'
import type { OverrideRow as Row } from './gameOverrides'
import OverrideRow from './OverrideRow.vue'

defineProps<{ game: LibraryGame; rows: Row[]; phone: boolean }>()
const emit = defineEmits<{
  /** One row's «Ripristina». */
  reset: [key: SettingKey]
  /** «Ripristina tutte», confirmed. */
  resetAll: []
  /** «Cambia altre impostazioni». */
  open: []
}>()

const { t } = useI18n()

const asking = ref(false)
const resetAllButton = ref<InstanceType<typeof DetailsAction> | null>(null)
function closeAsk() {
  asking.value = false
  void nextTick(() => (resetAllButton.value?.$el as HTMLElement | undefined)?.focus())
}
function confirmResetAll() {
  // The tab goes with its last row: the details show «Salvataggi» and take the focus there.
  asking.value = false
  emit('resetAll')
}
</script>

<template>
  <div class="flex flex-col gap-legacy-8">
    <p class="m-legacy-0 text-legacy-ink-muted">
      {{ t('details.settings.lead', { title: game.title }) }}
    </p>
    <DetailsCard class="divide-y divide-legacy-line overflow-hidden p-legacy-0 touch:p-legacy-0">
      <OverrideRow
        v-for="r in rows"
        :key="r.key"
        :row="r"
        :phone="phone"
        @reset="emit('reset', r.key)"
      />
    </DetailsCard>
    <div class="flex flex-wrap gap-legacy-8">
      <DetailsAction :icon="SlidersHorizontal" @click="emit('open')">
        {{ t('details.settings.more') }}
      </DetailsAction>
      <DetailsAction ref="resetAllButton" :icon="Undo2" @click="asking = true">
        {{ t('details.settings.resetAll') }}
      </DetailsAction>
    </div>

    <FlowDialog
      v-if="asking"
      :title="t('details.settings.resetAllTitle')"
      :tone="DialogTone.Danger"
      escape-closes
      @back="closeAsk"
    >
      <p class="m-legacy-0">{{ t('details.settings.resetAllText', { title: game.title }) }}</p>
      <template #actions>
        <Button :size="ButtonSize.Medium" data-nav-initial @click="closeAsk">
          {{ t('details.settings.cancel') }}
        </Button>
        <Button
          :variant="ButtonVariant.Danger"
          :size="ButtonSize.Medium"
          :icon="Undo2"
          @click="confirmResetAll"
        >
          {{ t('details.settings.resetAll') }}
        </Button>
      </template>
    </FlowDialog>
  </div>
</template>
