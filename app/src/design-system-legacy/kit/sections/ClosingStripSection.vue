<script setup lang="ts">
// What shows while the app closes with a game open (#86): the strip while saving and once saved,
// and the card it grows into when saving is slow or fails. The cards register their controller
// scope here too (as in the app): the arrows move between their buttons.
import ClosingAsk from '@/components/closing/ClosingAsk.vue'
import ClosingStrip from '@/components/closing/ClosingStrip.vue'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'

const diskFull = { code: 'saveFileFailed', params: { cause: 'other' } } as const
</script>

<template>
  <KitSection title="Closing strip">
    <KitState label="Saving: the icon pulses (still with reduced motion)">
      <ClosingStrip :saved="false" />
    </KitState>
    <KitState label="Saved: held 600 ms, then the app exits">
      <ClosingStrip :saved="true" />
    </KitState>
    <KitState label="Slow (10 s): the strip grows into a card, focus on Wait">
      <ClosingAsk :ask="{ kind: 'timeout' }" :focus="false" />
    </KitState>
    <KitState label="A save failed: what failed, close is the only way on">
      <ClosingAsk :ask="{ kind: 'failed', error: diskFull }" :focus="false" />
    </KitState>
    <template #review>
      <KitIssue title="«Lento» ha il cerchio tinto, «fallito» no">
        Nella card di ClosingAsk l'icona del caso lento sta su un cerchio warning-soft, quella del
        salvataggio fallito (il caso più grave) su un cerchio surface-raised neutro, perché non
        esiste un danger-soft. Il caso grave sembra il meno colorato dei due.
        <template #solution>
          Un token danger-soft (14% di danger, come warning-soft e success-soft) in colors.css,
          usato dal cerchio del caso fallito in ClosingAsk.vue.
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
