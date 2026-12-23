<script setup lang="ts">
// The changes «in prova» (Kit «QuickSettings» trial Banner, frames r06-g07-modifiche-in-prova-d /
// -p / -t): a neutral Banner with what they are and the two answers (undo, save for this game),
// and the third, «Salva invece per tutti i giochi …», as a Link. The desktop: the bar in one line
// and the Link under it; the phone: the Banner with its line on closing the game and the Link at
// its end; TV: the bar with the Link as its line.
import type { HTMLAttributes } from 'vue'
import { Save, Undo2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Banner, BannerLayout } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { Link, LinkPlacement } from '@/design-system/components/link'

// `class`: the Banner's place in the panel (two roots: it is not passed through by itself).
const props = defineProps<{
  title: string
  consoleName: string
  phone: boolean
  tv: boolean
  class?: HTMLAttributes['class']
}>()
const emit = defineEmits<{ discard: []; commit: ['game' | 'console'] }>()

const { t } = useI18n()
</script>

<template>
  <Banner
    :title="title"
    :layout="phone ? BannerLayout.Block : BannerLayout.Inline"
    :class="props.class"
  >
    <template v-if="phone" #default>{{ t('qm.trialHint') }}</template>
    <template v-else-if="tv" #default>
      <Link :placement="LinkPlacement.Standalone" @click="emit('commit', 'console')">{{
        t('qm.saveConsole', { console: consoleName })
      }}</Link>
    </template>
    <template #actions>
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Undo2"
        @click="emit('discard')"
        >{{ t('qm.undo') }}</Button
      >
      <Button :size="ButtonSize.Small" :icon="Save" @click="emit('commit', 'game')">{{
        t('qm.saveGame')
      }}</Button>
    </template>
    <template v-if="phone" #foot>
      <Link :placement="LinkPlacement.Standalone" @click="emit('commit', 'console')">{{
        t('qm.saveConsole', { console: consoleName })
      }}</Link>
    </template>
  </Banner>
  <FieldNote v-if="!phone && !tv">
    <Link :placement="LinkPlacement.Standalone" @click="emit('commit', 'console')">{{
      t('qm.saveConsole', { console: consoleName })
    }}</Link>
  </FieldNote>
</template>
