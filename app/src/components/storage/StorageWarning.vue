<script setup lang="ts">
// E13 «Spazio quasi finito» (Ridisegno 2 · 14, package `a12-000`, DS.md §4 «Banner»: the single
// form): a warning Banner with its title, «380 MB liberi su questo telefono.» («questo computer»
// off the phone), «Libera spazio» (Medium, small; on the desktop on the title's line, `inline`)
// and × «Chiudi l’avviso». Closed, it stays closed for this run of the app and comes back at the
// next start if the room is still low (`storageWarningClosed`). The shell mounts it on the phone at
// the top of the page, where the button opens «Spazio» (the shell's jump); on «Spazio» itself off
// the phone `freeUp` is the page's own action, taking the user to what frees room there. The room
// is asked again whenever the shell shows (useStorageStatus.ts).
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Banner, BannerLayout, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonSize } from '@/design-system/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useShellJump } from '@/components/shell/useShellJump'
import { sizeLabel } from '@/i18n/labels'
import { focusInitial } from '@/nav'
import { storageWarningClosed, useStorageStatus } from './useStorageStatus'
import { STORAGE_WARNING_IN_SHELL } from './variants'

const props = defineProps<{ freeUp?: () => void }>()
const { t } = useI18n()
const { status } = useStorageStatus()
const layout = useDeviceLayout()
// Mounted inside the shell, which provides the jump; elsewhere the button stays unavailable.
const jump = useShellJump()

const free = computed(() =>
  status.value?.low && !storageWarningClosed.value ? sizeLabel(status.value.free) : null,
)
// × takes itself away: the page around it gets the focus (its marked first control), never the
// page's body.
const banner = useTemplateRef<{ $el: HTMLElement }>('banner')
async function close() {
  const box = banner.value?.$el.parentElement
  const had = !!banner.value?.$el.contains(document.activeElement)
  storageWarningClosed.value = true
  await nextTick()
  if (had && box) focusInitial(box)
}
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
    ref="banner"
    :title="t('storage.lowTitle')"
    :tone="BannerTone.Warning"
    :layout="BannerLayout.Inline"
    closable
    :class="props.freeUp ? undefined : STORAGE_WARNING_IN_SHELL"
    @close="close"
  >
    {{
      layout.touchDensity.value
        ? t('storage.lowText', { free })
        : t('storage.lowTextHere', { free })
    }}
    <template #actions>
      <Button :size="ButtonSize.Small" :disabled="!props.freeUp && !jump" @click="press">
        {{ t('storage.freeUp') }}
      </Button>
    </template>
  </Banner>
</template>
