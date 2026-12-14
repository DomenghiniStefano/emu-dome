<script setup lang="ts">
// Kit proposal (library group, «Game file card»): when the file is not reachable the card says
// so where it now says «Su questo computer» (the same words as the details' head), and the path
// wraps at its separators and spaces first (`wrap-anywhere`) instead of in the middle of a word
// (`break-all`). Only shown on the Kit page.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { TriangleAlert } from '@lucide/vue'
import DetailsCard from '@/components/details/DetailsCard.vue'
import { deviceLine, gameFacts } from '@/components/details/gameFiles'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import type { LibraryGame, SettingDevice } from '@/emu'
import { sizeLabel } from '@/i18n/labels'

const props = defineProps<{ game: LibraryGame; device?: SettingDevice | null }>()

const { t } = useI18n()

const onDevice = computed(() => deviceLine(props.device, t))
const facts = computed(() => gameFacts(props.game, t))
</script>

<template>
  <DetailsCard class="gap-legacy-10">
    <Heading as="h2" :variant="HeadingVariant.Overline">{{ t('details.files.fileTitle') }}</Heading>
    <div class="flex flex-col gap-legacy-2">
      <span v-if="game.available" class="font-legacy-medium">{{ onDevice }}</span>
      <span v-else class="flex items-start gap-legacy-6 font-legacy-medium text-legacy-warning">
        <TriangleAlert class="mt-px flex-none" :size="16" :stroke-width="1.75" aria-hidden="true" />
        {{ t('errors.libraryGameUnavailable') }}
      </span>
      <span class="text-legacy-caption wrap-anywhere text-legacy-ink-muted">
        {{ game.path }} · {{ sizeLabel(game.size) }}
      </span>
    </div>
    <dl
      class="m-legacy-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-legacy-12 gap-y-legacy-2 text-legacy-caption text-legacy-ink-muted"
    >
      <template v-for="f in facts" :key="f.label">
        <dt>{{ f.label }}</dt>
        <dd class="m-legacy-0" :class="f.mono && 'font-legacy-mono break-all'">{{ f.value }}</dd>
      </template>
    </dl>
  </DetailsCard>
</template>
