<script setup lang="ts">
// The panel beside the Saves list (r08-v02 / v05): a game's saves or the import. Its head is the
// Kit's page head (`ed-page__head`: the title, its lead, an action on the right; a game's cover in
// the `cover` slot), its blocks in the default slot, laid out by `form`:
// - `side`: desktop and TV, the column beside the list, the head above the blocks;
// - `page`: the phone upright, the panel alone with the way back to the list («‹ Salvataggi») first;
// - `split`: the phone on its side, the way back and the head stacked in a column of their own
//   beside the blocks (232 · 1fr).
// On the phone the panel is the page, its title the page's `h1` and shown (the shell's bar says
// «Salvataggi»); beside the list it is an `h2` under the list's «Salvataggi».
// Ridisegno 2 · 05: on the phone the panel is an inner page of Saves: inside the AppShell its way
// back is the shell bar's (`ed-appbar__back`, innerPage); outside one, its own round «Indietro».
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { AppBarBack, useInnerPage } from '@/design-system/components/app-shell'
import { PAGE_HEAD, PAGE_LEAD, PAGE_TITLE } from '@/design-system/components/section-page/variants'
import { cn } from '@/design-system/lib/cn'

export type PanelForm = 'side' | 'page' | 'split'

const props = defineProps<{ title: string; lead?: string; form: PanelForm }>()
const emit = defineEmits<{ back: [] }>()

const { t } = useI18n()
const inShell = useInnerPage(() =>
  props.form === 'side' ? null : { title: t('shell.saves'), back: () => emit('back') },
)
const split = computed(() => props.form === 'split')
const heading = computed(() => (props.form === 'side' ? 'h2' : 'h1'))
const TITLE = cn(PAGE_TITLE, 'touch:block')
</script>

<template>
  <section
    :aria-label="title"
    :class="
      split
        ? 'grid min-w-0 grid-cols-(--saves-split-cols) items-start gap-x-6'
        : 'flex min-w-0 flex-col gap-(--d-block-gap)'
    "
  >
    <div :class="split ? 'flex min-w-0 flex-col items-start gap-3' : 'contents'">
      <AppBarBack v-if="form !== 'side' && !inShell" data-nav-initial @back="emit('back')" />
      <div data-slot="ed-page__head" :class="split ? 'flex flex-col items-start gap-3' : PAGE_HEAD">
        <div
          :class="
            split ? 'flex min-w-0 flex-col items-start gap-3' : 'flex min-w-0 items-center gap-4'
          "
        >
          <slot name="cover" />
          <div class="min-w-0">
            <!-- The page title's look without its `touch:hidden`: the phone shows it. -->
            <component :is="heading" data-slot="ed-page__title" :class="TITLE">
              {{ title }}
            </component>
            <p v-if="lead" data-slot="ed-page__lead" :class="PAGE_LEAD">{{ lead }}</p>
          </div>
        </div>
        <slot name="action" />
      </div>
    </div>
    <div :class="split ? 'flex min-w-0 flex-col gap-(--d-block-gap)' : 'contents'">
      <slot />
    </div>
  </section>
</template>
