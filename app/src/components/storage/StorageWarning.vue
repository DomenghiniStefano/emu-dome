<script setup lang="ts">
// E13 «Spazio quasi finito» (r12-e13-spazio-quasi-finito-p): a warning Banner, one line,
// «Spazio quasi finito: 380 MB liberi», with «Libera spazio» (Medium, small). The shell mounts it on
// the phone at the top of the page, where the button opens «Spazio» (the shell's jump); on «Spazio»
// itself off the phone `freeUp` is the page's own action, taking the user to what frees room there.
// The room is asked again whenever the shell shows (useStorageStatus.ts).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Banner, BannerLayout, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonSize } from '@/design-system/components/button'
import { useShellJump } from '@/components/shell/useShellJump'
import { sizeLabel } from '@/i18n/labels'
import { useStorageStatus } from './useStorageStatus'

const props = defineProps<{ freeUp?: () => void }>()
const { t } = useI18n()
const { status } = useStorageStatus()
// Mounted inside the shell, which provides the jump; elsewhere the button stays unavailable.
const jump = useShellJump()

const free = computed(() => (status.value?.low ? sizeLabel(status.value.free) : null))
function press() {
  if (props.freeUp) props.freeUp()
  else jump?.('manageSpace')
}
</script>

<template>
  <!-- In the shell, above the page: the page's side margins and its top room (the frame draws it
       as the page's first child). -->
  <Banner
    v-if="free"
    :tone="BannerTone.Warning"
    :layout="BannerLayout.Inline"
    :class="props.freeUp ? undefined : 'mx-(--d-page-x) mt-(--d-page-top) flex-none'"
  >
    {{ t('storage.low', { free }) }}
    <template #actions>
      <Button :size="ButtonSize.Small" :disabled="!props.freeUp && !jump" @click="press">
        {{ t('storage.freeUp') }}
      </Button>
    </template>
  </Banner>
</template>
