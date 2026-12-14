<script setup lang="ts">
// LabelledBlock: a block under its overline label, with the asides the app puts beside it (a
// link in the quick menu, a note in Settings and Controls), and without a head.
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardPad, CardVariant } from '@/design-system-legacy/components/card'
import { Kbd } from '@/design-system-legacy/components/kbd'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'
import { LinkRow } from '@/design-system-legacy/components/link-row'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import LabelledBlockProposal from '@/design-system-legacy/kit/proposals/LabelledBlockProposal.vue'
import { IssueStatus } from '@/design-system-legacy/kit/review'
</script>

<template>
  <KitSection title="LabelledBlock">
    <KitState label="Title only (Saves «In-game save», title-as h3)">
      <LabelledBlock title="In-game save" title-as="h3" class="w-legacy-menu max-w-full">
        <Card :pad="CardPad.Snug" class="flex-row items-center gap-legacy-8">
          <span class="min-w-legacy-0 flex-1 tabular-nums">Saved 21 Nov, 18:42 · 32 KB</span>
          <Button>Export</Button>
        </Card>
      </LabelledBlock>
    </KitState>
    <KitState label="Aside · a Link · LabelLink (quick menu «More slots»)">
      <LabelledBlock title="Quick saves" class="w-legacy-menu max-w-full">
        <template #aside>
          <Button :variant="ButtonVariant.Link" :size="ButtonSize.LabelLink">
            More slots and saves
          </Button>
        </template>
        <Card :pad="CardPad.Snug">Slots</Card>
      </LabelledBlock>
    </KitState>
    <KitState label="Aside · a note, text-legacy-caption (SettingsSection)">
      <LabelledBlock title="Most used" title-as="h3" class="w-legacy-menu max-w-full">
        <template #aside>
          <span class="text-legacy-caption text-legacy-ink-muted">Apply to every game</span>
        </template>
        <Card :variant="CardVariant.List">
          <LinkRow name="Screen effect" sub="Screen effects" value="CRT TV" />
        </Card>
      </LabelledBlock>
    </KitState>
    <KitState label="Aside · a note, text-legacy-caption-tall (Controls «Shortcuts to remember»)">
      <LabelledBlock title="Shortcuts to remember" class="w-legacy-menu max-w-full">
        <template #aside>
          <span class="text-legacy-caption-tall text-legacy-ink-muted"
            >Hold L3 and press a button</span
          >
        </template>
        <Card :variant="CardVariant.List">
          <div
            class="flex min-h-legacy-control-lg items-center gap-legacy-8 px-legacy-12 py-legacy-4"
          >
            <Kbd>R1</Kbd>
            <span>Quick save</span>
          </div>
        </Card>
      </LabelledBlock>
    </KitState>
    <KitState label="No head (quick menu's saves page, «all»)">
      <LabelledBlock class="w-legacy-menu max-w-full" aria-label="Quick saves">
        <Card :pad="CardPad.Snug">Every slot, no label above</Card>
      </LabelledBlock>
    </KitState>
    <KitState label="Long title and note in a narrow column (wraps)">
      <LabelledBlock title="Stick, grilletti e vibrazione del controller" class="w-legacy-field">
        <template #aside>
          <span class="text-legacy-caption text-legacy-ink-muted">Valgono per tutti i giochi</span>
        </template>
        <Card :pad="CardPad.Snug">Block</Card>
      </LabelledBlock>
    </KitState>

    <template #review>
      <KitIssue
        title="La testata cambia altezza con quello che ha accanto"
        :status="IssueStatus.Proposed"
      >
        L'altezza della testata dipende da cosa c'è a destra del titolo: titolo solo 14 px, nota
        `text-legacy-caption` 16 (Impostazioni), nota `text-legacy-caption-tall` o link 18
        (Controlli, menu rapido). Il contenuto parte quindi a 24, 26 o 28 px dall'etichetta: lo
        spazio cambia da una pagina all'altra, e due blocchi messi in griglia non si allineano. La
        nota la scrive chi usa il blocco, scegliendo ogni volta il tipo.
        <template #current>
          <div class="grid w-legacy-panel max-w-full grid-cols-3 gap-legacy-8">
            <LabelledBlock title="In-game save" title-as="h3">
              <Card :pad="CardPad.Snug">24</Card>
            </LabelledBlock>
            <LabelledBlock title="Most used" title-as="h3">
              <template #aside>
                <span class="text-legacy-caption text-legacy-ink-muted">Every game</span>
              </template>
              <Card :pad="CardPad.Snug">26</Card>
            </LabelledBlock>
            <LabelledBlock title="Quick saves" title-as="h3">
              <template #aside>
                <Button :variant="ButtonVariant.Link" :size="ButtonSize.LabelLink">
                  More slots
                </Button>
              </template>
              <Card :pad="CardPad.Snug">28</Card>
            </LabelledBlock>
          </div>
        </template>
        <template #proposed>
          <div class="grid w-legacy-panel max-w-full grid-cols-3 gap-legacy-8">
            <LabelledBlockProposal title="In-game save">
              <Card :pad="CardPad.Snug">28</Card>
            </LabelledBlockProposal>
            <LabelledBlockProposal title="Most used" note="Every game">
              <Card :pad="CardPad.Snug">28</Card>
            </LabelledBlockProposal>
            <LabelledBlockProposal title="Quick saves">
              <template #aside>
                <Button :variant="ButtonVariant.Link" :size="ButtonSize.LabelLink">
                  More slots
                </Button>
              </template>
              <Card :pad="CardPad.Snug">28</Card>
            </LabelledBlockProposal>
          </div>
        </template>
        <template #solution>
          in design-system/components/labelled-block/LabelledBlock.vue la testata `min-h-legacy-18`
          e una prop `note` disegnata dal blocco in `text-legacy-caption-tall
          text-legacy-ink-muted`; lo slot `#aside` resta per i link («Altri slot», «Imposta le
          velocità»). SettingsSection e ShortcutsToRemember passano `note` e tolgono il loro span.
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
