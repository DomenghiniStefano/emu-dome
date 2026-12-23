<script setup lang="ts">
// E12 in the quick menu (Kit «Pattern e regole»: a condition while playing is the HUD's indicator
// and a Banner in the quick menu, never a Dialog): «Il gioco non va a velocità piena» while it
// lasts, with the HUD Snackbar's own action, the lightest preset after its confirmation
// (slowApply.ts). With a controller the Snackbar cannot be reached: this is the way to it. No frame
// draws it: a Warning Banner with its one action a Medium; one line on the desktop and the TV,
// «Applica «Prestazioni massime»»; a block on the phone (as the trial Banner) with the Snackbar's
// short word, «Alleggerisci» (the preset's name did not fit the side panel), the preset in its
// accessible name.
import { computed, effectScope, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { Gauge } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { activeScopeRoot, focusBelow, focusInitial } from '@/nav'
import { Banner, BannerLayout, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonSize } from '@/design-system/components/button'
import { presetName } from '@/components/settings/presetChanges'
import { SLOW_PRESET, askSlowApply, slowConfirm } from '@/components/game/slowApply'

const props = defineProps<{ phone: boolean }>()

const { t, te } = useI18n()
const preset = computed(() => presetName(SLOW_PRESET, { t, te }))

// E12 ending (the preset applied, the confirmation gone and the focus back on the action) takes
// the Banner away: the focus goes to the control below it (else above), never to <body>.
// E12 ending while the confirmation is still open leaves it nothing to give the focus back to:
// once it closes, the menu's first focus takes it.
const banner = useTemplateRef<{ $el: HTMLElement }>('banner')
onBeforeUnmount(() => {
  const el = banner.value?.$el
  const active = document.activeElement
  const within = activeScopeRoot()
  if (active instanceof HTMLElement && el?.contains(active) && within) focusBelow(active, within)
  const menu = el?.closest<HTMLElement>('[data-slot="ed-qm"]')
  if (!slowConfirm.value || !menu) return
  const scope = effectScope(true)
  scope.run(() =>
    watch(slowConfirm, open => {
      if (open) return
      scope.stop()
      setTimeout(() => {
        const lost = !document.activeElement || document.activeElement === document.body
        if (lost && menu.isConnected) focusInitial(menu)
      })
    }),
  )
})
</script>

<template>
  <Banner
    ref="banner"
    :title="t('hud.slow')"
    :tone="BannerTone.Warning"
    :layout="props.phone ? BannerLayout.Block : BannerLayout.Inline"
  >
    <template #actions>
      <Button
        :size="ButtonSize.Small"
        :icon="Gauge"
        :aria-label="props.phone ? t('hud.slowApplyName', { preset }) : undefined"
        @click="askSlowApply"
        >{{ props.phone ? t('hud.slowApply') : t('qm.slowApply', { preset }) }}</Button
      >
    </template>
  </Banner>
</template>
