<script setup lang="ts">
// L10 «Come appare»: the cover with «Cambia…» (L12), «Nascondi dalla libreria». The name is
// changed in one place only, «…» › «Rinomina…» (#192).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Image as ImageIcon } from '@lucide/vue'
import { emu, type LibraryGame } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { Switch } from '@/design-system-legacy/components/switch'
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import DetailsAction from './DetailsAction.vue'
import DetailsCard from './DetailsCard.vue'
import { coverDescription } from './gameFiles'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{
  /** «Cambia…»: L12. */
  cover: []
}>()

const { t } = useI18n()
const failWith = useErrorSink()

async function setHidden(hidden: boolean) {
  try {
    await emu.library.setFlags(props.game.id, { hidden })
  } catch (e) {
    failWith(e)
  }
}

const coverLine = computed(() => coverDescription(props.game, t))
</script>

<template>
  <DetailsCard class="gap-10">
    <Heading as="h2" :variant="HeadingVariant.Overline">{{
      t('details.files.looksTitle')
    }}</Heading>
    <div class="flex items-center gap-10">
      <GameCover
        :size="CoverSize.Row"
        class="flex-none"
        :game="game"
        :badge="false"
        :title="false"
      />
      <div class="min-w-0 flex-1">
        <div class="font-medium">{{ t('details.files.cover') }}</div>
        <div class="text-caption text-ink-muted">{{ coverLine }}</div>
      </div>
      <DetailsAction :icon="ImageIcon" @click="emit('cover')">
        {{ t('details.files.coverChange') }}
      </DetailsAction>
    </div>
    <div class="flex items-center gap-10">
      <span class="min-w-0 flex-1 font-medium">{{ t('library.menu.hide') }}</span>
      <Switch
        :model-value="game.hidden"
        :aria-label="t('library.menu.hide')"
        @update:model-value="setHidden"
      />
    </div>
  </DetailsCard>
</template>
