<script setup lang="ts">
// V05 «Scegli il gioco» (r08-v05): every library game in title order as GameRows (its console
// under the title), the current target «where you are» (the phone: its check, no chevrons, frame
// r08-v05-p-2) and focused first; a choice closes it.
// Controller / keyboard: the Dialog's own nav scope; B / Esc close it.
import { useI18n } from '@/i18n/typed'
import type { LibraryGame } from '@/emu'
import { Dialog } from '@/design-system/components/dialog'
import { GameRow, GameRowKind } from '@/design-system/components/game-row'
import { List } from '@/design-system/components/list'
import { coverOf } from '@/components/cover/coverOf'

defineProps<{ games: LibraryGame[]; chosen: LibraryGame | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ choose: [LibraryGame] }>()

const { t } = useI18n()
</script>

<template>
  <Dialog v-model:open="open" :title="t('saves.importer.pickTitle')" drag>
    <List>
      <GameRow
        v-for="(g, i) in games"
        :key="g.id"
        v-bind="coverOf(g)"
        :kind="GameRowKind.Saves"
        pick
        :meta="t(`console.${g.console}`)"
        :current="g.id === chosen?.id"
        :data-nav-initial="(chosen ? g.id === chosen.id : i === 0) ? '' : undefined"
        @open="emit('choose', g)"
      />
    </List>
  </Dialog>
</template>
