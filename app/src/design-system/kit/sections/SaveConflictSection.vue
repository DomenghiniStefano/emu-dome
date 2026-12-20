<script setup lang="ts">
// Kit «SaveConflict» (project/components/SaveConflict/preview.html), block by block: the wide
// Dialog drawn at rest (DialogPanel) with the two sides, on the desktop, the phone and TV. No side
// has a picture (README «Nessuna immagine»). «Decidi dopo» is the safe way out and the first focus.
// Fake data; each sample only at its own density.
import { ButtonEmphasis } from '@/design-system/components/button'
import { DialogPanel, DialogSize, type DialogAction } from '@/design-system/components/dialog'
import { SaveConflict, SaveConflictSide } from '@/design-system/components/save-conflict'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const here = [
  { label: 'Salvato', value: 'Ieri, 16:40' },
  { label: 'Tempo di gioco', value: '12 h 10 min' },
  { label: 'Dimensione', value: '128 kB' },
]
const there = [
  { label: 'Salvato', value: 'Ieri, 19:20' },
  { label: 'Tempo di gioco', value: '—' },
  { label: 'Dimensione', value: '128 kB' },
]
const later: DialogAction[] = [
  { label: 'Decidi dopo', emphasis: ButtonEmphasis.Low, first: true, run: () => {} },
]
const device = () =>
  is(KitDensity.Desktop)
    ? 'Questo computer'
    : is(KitDensity.Touch)
      ? 'Questo telefono'
      : 'Questa TV'
</script>

<template>
  <section :class="block">
    <h3 :class="head">
      {{
        is(KitDensity.Desktop)
          ? 'Scrivania · Dialog'
          : is(KitDensity.Touch)
            ? 'Telefono · data-density="touch"'
            : 'TV · data-layout="tv"'
      }}
    </h3>
    <div :class="ex">
      <DialogPanel
        :size="DialogSize.Wide"
        title="Due versioni del salvataggio di Pocket Quest Advance"
        text="Scegli quale tenere. L’altra resta tra i backup."
        :actions="later"
        :style="is(KitDensity.Touch) ? w(360) : is(KitDensity.Desktop) ? w(720) : {}"
      >
        <SaveConflict>
          <SaveConflictSide :name="device()" :facts="here" />
          <SaveConflictSide name="Telefono di Giulia" newest :facts="there" />
        </SaveConflict>
      </DialogPanel>
      <span :class="cap"
        >Le due versioni una accanto all’altra (sul telefono una sotto l’altra), senza immagine, con
        i dati che servono a scegliere; «Più recente» come Badge neutro; nessuna Principale</span
      >
    </div>
    <div :class="ex">
      <SaveConflict :style="is(KitDensity.Touch) ? w(360) : w(720)">
        <SaveConflictSide :name="device()" :facts="here" disabled />
        <SaveConflictSide name="Telefono di Giulia" newest :facts="there" busy />
      </SaveConflict>
      <span :class="cap"
        >busy / disabled: la scelta inviata a Google Drive gira, l’altra aspetta (Cloud, G04)</span
      >
    </div>
  </section>
</template>
