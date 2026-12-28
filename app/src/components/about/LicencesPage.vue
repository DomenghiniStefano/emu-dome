<script setup lang="ts">
// `about.lic` (Trello #44), in the Settings page's place: EmuDome, the cores this build ships and
// the other components, each with its licence and version; choosing one shows its licence files'
// whole text and where its source is. No frame draws it: a page under «Informazioni», of the Kit's
// parts (SectionPage with its way back, List, a Card per file).
// Controller: the shell's nav scope; every text is focusable, in steps no taller than the window
// (licences.ts), so all of it can be read with the d-pad. B goes back from a text to the list, on
// the row it came from, then to «Informazioni» (this part's own `back`, nav.ts `useNavSection`).
import { nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { Licence } from '@/emu'
import { Card, CardText, CardTextKind } from '@/design-system/components/card'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SectionPage } from '@/design-system/components/section-page'
import { Text, TextTone } from '@/design-system/components/text'
import { useSay } from '@/i18n/message'
import { focusInitial, useNavSection } from '@/nav'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { innerSlide } from '@/components/shell/pageMotion'
import { licenceLine, licenceName } from './licences'
import { useColumnNav } from './useColumnNav'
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
/** The phone: a licence slides in over the list and back (shell/pageMotion.ts `innerSlide`). */
const touch = useDeviceLayout().touchDensity
/** The row last opened: the way back lands on it; the first row before any is opened. */
const last = ref<string | null>(null)
async function focusFirst() {
  await nextTick()
  if (root.value) focusInitial(root.value)
}
function back() {
  if (opened.value) {
    close()
    void focusFirst()
  } else emit('close')
}
useNavSection(root, {
  back: () => {
    back()
    return true
  },
})
useColumnNav(root)
/** The row pressed is gone at once: the focus goes to the text's page before its files are read. */
function show(l: Licence) {
  last.value = l.id
  void open(l)
  void focusFirst()
}
/** Where the page put the focus when it opened: the rows, read a moment later, take it from there,
 * not from wherever the user has moved it meanwhile. */
let openedOn: Element | null = null
onMounted(async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
  openedOn = document.activeElement
})
watch(rows, () => {
  if (!opened.value && document.activeElement === openedOn) void focusFirst()
})
</script>

<template>
  <div ref="root" class="relative flex min-w-0 flex-col overflow-x-clip">
    <Transition v-bind="innerSlide(touch, !!opened)">
      <SectionPage
        v-if="!opened"
        as="div"
        grow
        :title="t('about.licences.title')"
        back
        @back="back"
      >
        <div class="flex flex-col gap-(--d-block-in)">
          <Text :tone="TextTone.Muted" tabindex="0" data-ring>{{ t('about.licences.intro') }}</Text>
          <Text :tone="TextTone.Muted" tabindex="0" data-ring>{{ t('about.licences.games') }}</Text>
          <Text :tone="TextTone.Muted" tabindex="0" data-ring>{{
            t('about.licences.trademarks')
          }}</Text>
        </div>
        <List>
          <ListItem
            v-for="l in rows"
            :key="l.id"
            :data-nav-initial="l.id === (last ?? rows[0]?.id) ? '' : undefined"
            :title="name(l)"
            :trail="ListItemTrail.Page"
            @click="show(l)"
          >
            <!-- Not the row's `sub`, which is cut to one line: a licence is read whole. -->
            <template #below>
              <CardText as="span">{{ say(licenceLine(l)) }}</CardText>
            </template>
          </ListItem>
        </List>
      </SectionPage>

      <SectionPage
        v-else
        as="div"
        grow
        :title="name(opened)"
        :lead="say(licenceLine(opened))"
        back
        @back="back"
      >
        <CardText :kind="CardTextKind.Path" tabindex="0" data-ring>
          {{ t('about.licences.source', { url: opened.source }) }}
        </CardText>
        <FieldNote v-if="!texts">{{ t('about.reading') }}</FieldNote>
        <LabelledBlock v-for="x in texts ?? []" :key="x.file" :title="x.file">
          <Card>
            <p
              v-for="(para, i) in x.paragraphs"
              :key="i"
              class="m-0 font-mono text-(length:--d-caption-fs) leading-(--d-caption-lh) wrap-anywhere whitespace-pre-wrap"
            >
              <span
                v-for="(step, j) in para"
                :key="j"
                tabindex="0"
                data-ring
                class="block"
                v-text="step"
              />
            </p>
          </Card>
        </LabelledBlock>
      </SectionPage>
    </Transition>
  </div>
</template>
