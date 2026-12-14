<script setup lang="ts">
// `about.lic` (Trello #44), a functional placeholder until the owner designs it: the Settings
// page's place shows EmuDome, the cores this build ships and the other components, each with its
// licence and version; choosing one shows its licence files' text. Built from existing primitives
// only (the page's heading, a list card of LinkRow, a card of text).
// Controller: the shell's nav scope; B goes back from a text to the list, then to «Informazioni»
// (this part's own `back`, nav.ts `useNavSection`).
import { nextTick, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft } from '@lucide/vue'
import type { Licence } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { LinkRow } from '@/design-system-legacy/components/link-row'
import { useSay } from '@/i18n/message'
import { focusInitial, useNavSection } from '@/nav'
import { licenceLine, licenceName, paragraphs, reflowParagraph } from './licences'
import { useLicences } from './useLicences'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const say = useSay()
const { rows, opened, texts, open, close } = useLicences()

const name = (l: Licence) => {
  const n = licenceName(l)
  return typeof n === 'string' ? n : say(n)
}

const root = ref<HTMLElement | null>(null)
function back() {
  if (opened.value) {
    close()
    void nextTick(() => root.value && focusInitial(root.value))
  } else emit('close')
}
useNavSection(root, {
  back: () => {
    back()
    return true
  },
})
async function show(l: Licence) {
  await open(l)
  await nextTick()
  if (root.value) focusInitial(root.value)
}
onMounted(() => root.value && focusInitial(root.value))
</script>

<template>
  <div ref="root" class="flex flex-col gap-legacy-8">
    <Button
      :variant="ButtonVariant.Text"
      :size="ButtonSize.Bare"
      class="self-start"
      :data-nav-initial="opened ? '' : undefined"
      @click="back"
    >
      <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ opened ? t('about.licences.title') : t('settings.pages.about.name') }}
    </Button>

    <template v-if="!opened">
      <div class="flex flex-col gap-legacy-4">
        <Heading>{{ t('about.licences.title') }}</Heading>
        <div class="text-legacy-ink-muted">{{ t('about.licences.intro') }}</div>
        <div class="text-legacy-ink-muted">{{ t('about.licences.games') }}</div>
        <div class="text-legacy-ink-muted">{{ t('about.licences.trademarks') }}</div>
      </div>
      <Card :variant="CardVariant.List">
        <LinkRow
          v-for="(l, i) in rows"
          :key="l.id"
          :data-nav-initial="i === 0 ? '' : undefined"
          :name="name(l)"
          :sub="say(licenceLine(l))"
          @click="show(l)"
        />
      </Card>
    </template>

    <template v-else>
      <div class="flex flex-col gap-legacy-4">
        <Heading>{{ name(opened) }}</Heading>
        <div class="text-legacy-ink-muted">{{ say(licenceLine(opened)) }}</div>
        <div class="text-legacy-caption break-all text-legacy-ink-muted">
          {{ t('about.licences.source', { url: opened.source }) }}
        </div>
      </div>
      <Card v-for="x in texts" :key="x.file" class="gap-legacy-8">
        <Heading :variant="HeadingVariant.Overline" as="h3">{{ x.file }}</Heading>
        <!-- One focusable block per paragraph: the d-pad steps through a long text, which
             scrolls with the focus. -->
        <p
          v-for="(para, i) in paragraphs(x.text)"
          :key="i"
          tabindex="0"
          class="m-legacy-0 font-legacy-mono text-legacy-caption break-words whitespace-pre-wrap"
        >
          {{ reflowParagraph(para) }}
        </p>
      </Card>
    </template>
  </div>
</template>
