<script setup lang="ts">
// What signing in gives (#227, #183): the signed-in Cloud page drawn small behind the pitch, by
// the real components (CloudStatusCard, CloudGameRow) from a fixed sample state (cloudPreview.ts):
// the saves are safe, and the user's own games, the last played first. It pretends nothing: the
// whole picture is `inert` and `aria-hidden` (no focus, no press, skipped by nav.ts), blurred and
// faded toward the bottom (`legacy-preview-veil`), and fills the room the page has left; what does not
// fit is cut by the fade.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import RowColumns from '@/components/settings/RowColumns.vue'
import { library } from '@/lib/library'
import CloudGameRow from './CloudGameRow.vue'
import CloudStatusCard from './CloudStatusCard.vue'
import { CloudPlace } from './cloudGames'
import { PREVIEW_ROWS, previewGames, previewStatus } from './cloudPreview'

const { t } = useI18n()

const games = computed(() => previewGames(library.games, PREVIEW_ROWS, c => t(`console.${c}`)))
const status = computed(() => previewStatus(Date.now(), games.value.length))
</script>

<template>
  <!-- The picture is laid over the room (absolute): its own height never pushes the page. -->
  <div class="relative min-h-legacy-preview-min flex-1" inert aria-hidden="true">
    <div
      class="legacy-preview-veil absolute inset-legacy-0 flex flex-col gap-legacy-8 overflow-hidden"
    >
      <CloudStatusCard
        :status="status"
        :progress="null"
        :title-of="id => games.find(g => g.id === id)?.title ?? ''"
        :choosing="null"
      />
      <Card :variant="CardVariant.List">
        <RowColumns>
          <CloudGameRow
            v-for="g in games"
            :key="g.id"
            :game="g"
            :place="CloudPlace.Device"
            :busy="false"
          />
        </RowColumns>
      </Card>
    </div>
  </div>
</template>
