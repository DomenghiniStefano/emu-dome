<script setup lang="ts">
// One issue under a section of the Kit page (as the old Kit's): the problem in words, what it looks
// like now («Ora») and the proposed solution («Proposta») side by side, both rendered with the real
// components, then the solution in words. Written in the section's own file; a decided issue is
// deleted once the change is in the component.
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Card } from '@/design-system/components/card'
import { IssueStatus, ISSUE_STATUS_LABELS, useKitIssue } from '@/design-system/kit/review'

const props = withDefaults(defineProps<{ title: string; status?: IssueStatus }>(), {
  status: IssueStatus.Open,
})
useKitIssue(() => props.status)

const TONE: Record<IssueStatus, BadgeTone> = {
  [IssueStatus.Open]: BadgeTone.Warning,
  [IssueStatus.Proposed]: BadgeTone.Neutral,
  [IssueStatus.Decided]: BadgeTone.Success,
}
const side = 'm-0 flex min-w-0 flex-1 basis-80 flex-col gap-1'
const cap = 'text-caption text-ink-muted'
</script>

<template>
  <Card as="article" class="flex flex-col gap-2">
    <header class="flex flex-wrap items-center gap-2">
      <Badge :tone="TONE[status]">{{ ISSUE_STATUS_LABELS[status] }}</Badge>
      <h3 class="m-0 text-label text-ink">{{ title }}</h3>
    </header>
    <div class="text-body text-ink-muted"><slot /></div>
    <div v-if="$slots.current || $slots.proposed" class="flex flex-wrap gap-3">
      <figure v-if="$slots.current" :class="side">
        <figcaption :class="cap">Ora</figcaption>
        <div class="flex flex-wrap items-start gap-2"><slot name="current" /></div>
      </figure>
      <figure v-if="$slots.proposed" :class="side">
        <figcaption :class="cap">Proposta</figcaption>
        <div class="flex flex-wrap items-start gap-2"><slot name="proposed" /></div>
      </figure>
    </div>
    <p v-if="$slots.solution" class="m-0 text-body text-ink">
      <span class="text-label">Soluzione: </span><slot name="solution" />
    </p>
  </Card>
</template>
