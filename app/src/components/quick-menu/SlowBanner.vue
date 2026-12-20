<script setup lang="ts">
// E12 in the quick menu (Kit «Pattern e regole»: a condition while playing is the HUD's indicator
// and a Banner in the quick menu, never a Dialog): «Il gioco non va a velocità piena» while it
// lasts, with the HUD Snackbar's own action, the lightest preset after its confirmation
// (slowApply.ts). With a controller the Snackbar cannot be reached: this is the way to it. No frame
// draws it: a Warning Banner with its one action a Medium; one line on the desktop and the TV,
// «Applica «Prestazioni massime»»; a block on the phone (as the trial Banner) with the Snackbar's
// short word, «Alleggerisci» (the preset's name did not fit the side panel), the preset in its
// accessible name.
import { computed } from 'vue'
import { Gauge } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Banner, BannerLayout, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonSize } from '@/design-system/components/button'
import { presetName } from '@/components/settings/presetChanges'
import { SLOW_PRESET, askSlowApply } from '@/components/game/slowApply'

const props = defineProps<{ phone: boolean }>()

const { t, te } = useI18n()
const preset = computed(() => presetName(SLOW_PRESET, { t, te }))
</script>

<template>
  <Banner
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
