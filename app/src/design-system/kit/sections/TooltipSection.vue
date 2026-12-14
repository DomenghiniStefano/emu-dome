<script setup lang="ts">
// Kit «Tooltip» (project/components/Tooltip/preview.html): its look at rest (tooltipVariants on a
// plain element) over the icon alone it names; the real one opens on those buttons with a mouse at
// rest or the keyboard's focus. Desktop only: in the phone's and TV's density it never opens.
import { Ellipsis, Search } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { TOOLTIP_KBD, tooltipVariants } from '@/design-system/components/tooltip'

const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const pair = 'flex flex-col items-center gap-1.5'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
</script>

<template>
  <section class="flex flex-col gap-4">
    <h3 class="m-0 text-subhead text-ink">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="pair">
          <span :class="tooltipVariants()">Altre azioni</span>
          <Button :emphasis="ButtonEmphasis.Low" :icon="Ellipsis" label="Altre azioni" />
        </div>
        <span :class="cap">Il nome di un bottone a sola icona</span>
      </div>
      <div :class="ex">
        <div :class="pair">
          <span :class="tooltipVariants()"
            >Cerca ovunque
            <KbdRow><Kbd :class="TOOLTIP_KBD">Ctrl</Kbd><Kbd :class="TOOLTIP_KBD">K</Kbd></KbdRow>
          </span>
          <Button
            :icon="Search"
            label="Cerca"
            :shortcut="['Ctrl', 'K']"
            aria-keyshortcuts="Control+K"
          />
        </div>
        <span :class="cap">Con la scorciatoia</span>
      </div>
      <div :class="ex">
        <span :class="tooltipVariants()">Altoparlanti (Realtek High Definition Audio)</span>
        <span :class="cap">Il testo intero di un valore tagliato</span>
      </div>
    </div>
  </section>
</template>
