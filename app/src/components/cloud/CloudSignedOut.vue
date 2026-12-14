<script setup lang="ts">
// The Cloud section before the sign-in (Trello #31, mockup section 1): what the sync does in
// three points, side by side as the window allows, and «Accedi con Google», then «Come funziona»
// closed (CloudHowFold, as signed in; #227). From the top of the section, never centred in it: no
// empty band above and below on the phone (#183), none on the right of a wide window (#227). A build without the Google client (`configured` false)
// or a system that cannot sign in yet (`supported` false, Android) keeps the button disabled and
// says why with the existing `cloudNotConfigured` / `cloudSignInUnsupported` texts.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check, LogIn } from '@lucide/vue'
import type { CloudStatus, ErrorCode } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { errorText } from '@/i18n/labels'
import CloudHowFold from './CloudHowFold.vue'
import CloudPreview from './CloudPreview.vue'

const props = defineProps<{ status: CloudStatus; signingIn: boolean }>()
const emit = defineEmits<{ signIn: [] }>()
const { t } = useI18n()

/** Why the button cannot be used, else null. */
const blocked = computed<ErrorCode | null>(() => {
  if (!props.status.configured) return { code: 'cloudNotConfigured' }
  if (!props.status.supported) return { code: 'cloudSignInUnsupported' }
  return null
})
/** The last failure (an expired access, say), when the button can be used. */
const failure = computed(() => (blocked.value ? null : props.status.error))
const POINTS = ['saves', 'settings', 'games'] as const
</script>

<template>
  <div class="flex flex-1 flex-col gap-legacy-24">
    <section class="flex w-full flex-col gap-legacy-12">
      <Heading as="h1" :variant="HeadingVariant.Display">{{ t('cloud.signedOut.title') }}</Heading>
      <p class="m-legacy-0 max-w-legacy-page text-legacy-lead text-legacy-ink-muted">
        {{ t('cloud.signedOut.lead') }}
      </p>
      <ul
        class="m-legacy-0 grid list-none grid-cols-[repeat(auto-fit,minmax(var(--spacing-legacy-tile-min),1fr))] gap-x-legacy-24 gap-y-legacy-8 p-legacy-0 text-legacy-lead"
      >
        <li v-for="p in POINTS" :key="p" class="flex gap-legacy-8">
          <!-- Down to sit on the text's first line. -->
          <Check
            class="mt-legacy-4 flex-none text-legacy-success"
            :size="16"
            :stroke-width="2"
            aria-hidden="true"
          />
          <span>{{ t(`cloud.signedOut.${p}`) }}</span>
        </li>
      </ul>
      <div class="mt-legacy-4 flex flex-wrap items-center gap-legacy-8">
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Large"
          :disabled="blocked !== null"
          :loading="signingIn"
          :icon="LogIn"
          data-nav-initial
          @click="emit('signIn')"
        >
          {{ t('cloud.signedOut.signIn') }}
        </Button>
        <span class="text-legacy-caption text-legacy-ink-muted">{{
          signingIn ? t('cloud.signedOut.signingIn') : t('cloud.signedOut.privacy')
        }}</span>
      </div>
      <p v-if="blocked" class="m-legacy-0 text-legacy-ink-muted">{{ errorText(blocked) }}</p>
      <p v-else-if="failure" class="m-legacy-0 text-legacy-danger" role="alert">
        {{ errorText(failure) }}
      </p>
    </section>
    <CloudHowFold />
    <CloudPreview />
  </div>
</template>
