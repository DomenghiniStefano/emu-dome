<script setup lang="ts">
// G03 inside the starting scene (Trello #31): the newest saves come down from Drive before the
// game opens. It says it checks Drive until the pull knows of something to download (its total,
// #197): saves already equal on both sides are not downloaded. «Gioca senza aspettare» stops the
// pull before its next file and the game opens with this device's saves. Mounted only while a
// pull runs (GameFlowOverlays), with a nav scope of its own so A presses the button.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SkipForward } from '@lucide/vue'
import { emu, type CloudProgress } from '@/emu'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import { useNavScope } from '@/nav'
import { transferShare } from './cloud'
import { failCloud } from './cloudState'

const props = defineProps<{ progress: CloudProgress }>()
const { t } = useI18n()

const text = computed(() =>
  transferShare(props.progress) === null ? t('cloud.pull.checking') : t('cloud.pull.text'),
)

const root = ref<HTMLElement | null>(null)
useNavScope(root, { autofocus: true })

const skipped = ref(false)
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
  <div ref="root" class="flex flex-col items-center gap-legacy-8">
    <p class="m-legacy-0 text-center text-legacy-ink-muted">
      {{ skipped ? t('cloud.pull.skipped') : text }}
    </p>
    <Button
      :size="ButtonSize.Medium"
      :icon="SkipForward"
      :disabled="skipped"
      data-nav-initial
      @click="skip"
    >
      {{ t('cloud.pull.skip') }}
    </Button>
  </div>
</template>
