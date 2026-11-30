<script setup lang="ts">
// The Cloud section's games (#190): two views, «Questo dispositivo» and «Su cloud», each with
// every game of its place, those needing an action on top (here: not on Drive yet, «Carica»; on
// the cloud: missing here, «Scarica»), then the ones in both places (cloudGames.ts). The console
// chips and the search field filter the view; «Aggiorna» (icon and words: a phone has no
// tooltip) reads Drive again. The list is the shared
// one (cloudState.ts), joined with the library as it is now (a game added or removed since the
// read shows at once, without asking Drive). Its state is always said in words: until the first
// answer one line «Leggo i giochi su Google Drive…» with a turning icon (nothing to measure); a
// first read that failed (cloudTimedOut after a minute at most) says why and offers «Riprova»;
// while it is read again «Aggiorna» turns and the rows stay.
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { LoaderCircle, RefreshCw, Search } from '@lucide/vue'
import type { ConsoleId } from '@/emu'
import { Button, ButtonSize } from '@/design-system/components/button'
import { Card, CardVariant } from '@/design-system/components/card'
import { EmptyState, EmptyStateVariant } from '@/design-system/components/empty-state'
import { Heading, HeadingVariant } from '@/design-system/components/heading'
import { Input, InputVariant } from '@/design-system/components/input'
import { Segmented, SegmentedItem, SegmentedVariant } from '@/design-system/components/segmented'
import ConsoleChips from '@/components/library/ConsoleChips.vue'
import RowColumns from '@/components/settings/RowColumns.vue'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { errorText } from '@/i18n/labels'
import { library } from '@/lib/library'
import CloudGameRow from './CloudGameRow.vue'
import { CloudPlace, placeChips, placeRows, withLibrary } from './cloudGames'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'

const { t } = useI18n()
const { touchDensity: phone } = useDeviceLayout()
const { busy, act, cancel, refresh } = useCloudGames()

const PLACES = [CloudPlace.Device, CloudPlace.Drive] as const
const place = ref<CloudPlace>(CloudPlace.Device)
const consoleFilter = ref<ConsoleId | 'all'>('all')
const query = ref('')

function pick(v: string) {
  // A toggle group lets its chosen item go: the view stays as it was then.
  const next = PLACES.find(p => p === v)
  if (next) place.value = next
}

const games = computed(() => withLibrary(cloud.games, library.games))
const chips = computed(() => placeChips(games.value, place.value))
/** A console chip that is gone from this view (another view, a game removed): back to «Tutti». */
const shownConsole = computed(() =>
  chips.value.some(c => c.id === consoleFilter.value) ? consoleFilter.value : 'all',
)
const rows = computed(() =>
  placeRows(games.value, place.value, { console: shownConsole.value, query: query.value }),
)
/** Nothing in this place at all (not only nothing matching). */
const placeEmpty = computed(() => (chips.value[0]?.count ?? 0) === 0)
</script>

<template>
  <section class="flex flex-col gap-8" :aria-busy="cloud.gamesLoading ? 'true' : undefined">
    <div class="flex items-center justify-between gap-8">
      <Heading as="h2" :variant="HeadingVariant.Overline">{{ t('cloud.games.title') }}</Heading>
      <Button
        v-if="cloud.gamesLoaded"
        :size="ButtonSize.RowTool"
        :icon="RefreshCw"
        :loading="cloud.gamesLoading"
        @click="refresh"
      >
        {{ t('cloud.games.refresh') }}
      </Button>
    </div>
    <Segmented
      :model-value="place"
      :variant="SegmentedVariant.Stacked"
      :aria-label="t('cloud.games.places')"
      @update:model-value="pick"
    >
      <SegmentedItem v-for="p in PLACES" :key="p" :value="p">
        {{ t(`cloud.games.place.${p}`) }}
      </SegmentedItem>
    </Segmented>
    <template v-if="cloud.gamesLoaded">
      <div class="flex flex-wrap items-center gap-8">
        <ConsoleChips
          v-model="consoleFilter"
          class="touch:w-full"
          :chips="chips"
          :initial="false"
          :short="phone"
        />
        <label
          class="flex h-control min-w-0 flex-1 basis-card-min items-center gap-8 rounded-control border border-line-strong bg-surface-raised px-8 text-ink-muted touch:h-touch"
        >
          <Search :size="16" :stroke-width="1.75" aria-hidden="true" />
          <span class="sr-only">{{ t('cloud.games.search') }}</span>
          <Input
            v-model="query"
            :variant="InputVariant.Bare"
            type="search"
            :placeholder="t('cloud.games.search')"
          />
        </label>
      </div>
      <Card v-if="rows.length" :variant="CardVariant.List">
        <RowColumns>
          <CloudGameRow
            v-for="g in rows"
            :key="g.id"
            :game="g"
            :place="place"
            :busy="busy(g.id)"
            @act="a => act(g.id, g.title, a)"
            @cancel="cancel(g.id)"
          />
        </RowColumns>
      </Card>
      <EmptyState
        v-else
        as="div"
        :variant="EmptyStateVariant.Card"
        :text="placeEmpty ? t(`cloud.games.empty.${place}`) : t('cloud.games.noMatch')"
      />
    </template>
    <EmptyState
      v-else-if="cloud.gamesError !== null && !cloud.gamesLoading"
      as="div"
      :variant="EmptyStateVariant.Card"
      :text="errorText(cloud.gamesError)"
    >
      <Button :icon="RefreshCw" @click="refresh">
        {{ t('cloud.list.retry') }}
      </Button>
    </EmptyState>
    <Card v-else class="flex-row items-center gap-8 text-ink-muted" role="status">
      <LoaderCircle class="animate-busy-spin" :size="18" :stroke-width="1.75" aria-hidden="true" />
      <span>{{ t('cloud.games.loading') }}</span>
    </Card>
  </section>
</template>
