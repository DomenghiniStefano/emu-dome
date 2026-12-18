<script setup lang="ts">
// G03 inside the starting scene (Trello #31; frame r04-g01-scena-di-avvio-p, state «G03»): the
// newest saves come down from Drive before the game opens. Its Progress says it checks Drive until
// the pull knows of something to download (its total, #197; saves already equal on both sides are
// not downloaded), then how far it is. «Gioca senza aspettare» (Medium) stops the pull before its
// next file and the game opens with this device's saves. Mounted only while a pull runs
// (GameFlowOverlays), with a nav scope of its own so A presses the button.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SkipForward } from '@lucide/vue'
import { emu, type CloudProgress } from '@/emu'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Progress } from '@/design-system/components/progress'
import { SCENE_BAR, SCENE_COLUMN } from '@/components/game/scene'
import { useNavScope } from '@/nav'
import { transferShare } from './cloud'
import { failCloud } from './cloudState'

const props = defineProps<{ progress: CloudProgress }>()
const { t } = useI18n()

const share = computed(() => transferShare(props.progress))
const skipped = ref(false)
const label = computed(() => {
  if (skipped.value) return t('cloud.pull.skipped')
  return share.value === null ? t('cloud.pull.checking') : t('cloud.pull.text')
})

const root = ref<HTMLElement | null>(null)
useNavScope(root, { autofocus: true })

async function skip() {
  const id = props.progress.game
  if (!id || skipped.value) return
  skipped.value = true
  try {
    await emu.cloud.skipPull(id)
  } catch (e) {
    failCloud(e)
  }
}
</script>

<template>
  <div ref="root" :class="SCENE_COLUMN">
    <Progress :label :value="share" :class="SCENE_BAR" />
    <Button
      :emphasis="ButtonEmphasis.Medium"
      :icon="SkipForward"
      :disabled="skipped"
      data-nav-initial
      @click="skip"
      >{{ t('cloud.pull.skip') }}</Button
    >
  </div>
</template>
