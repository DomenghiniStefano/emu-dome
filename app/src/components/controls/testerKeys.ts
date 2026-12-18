// S04's TesterCard: the controller's keys in the Kit's order (L L2 R2 R, the d-pad, A B X Y,
// Select Start L3 R3), each by its position, named as the connected controller prints it.
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '@lucide/vue'
import type { Component } from 'vue'
import type { PadFamily, Pos } from '@/emu'
import { KbdShape } from '@/design-system/components/kbd'
import type { TesterKey } from '@/design-system/components/tester-card'
import { FACES, posName } from '@/lib/controls'

const DPAD: [Pos, Component][] = [
  ['left', ChevronLeft],
  ['up', ChevronUp],
  ['down', ChevronDown],
  ['right', ChevronRight],
]

export function testerKeys(family: PadFamily): TesterKey[] {
  const key = (pos: Pos, shape: KbdShape, icon?: Component): TesterKey => ({
    id: pos,
    label: posName(family, pos, false),
    shape,
    icon,
  })
  return [
    ...(['l1', 'l2', 'r2', 'r1'] as const).map(p => key(p, KbdShape.Shoulder)),
    ...DPAD.map(([p, icon]) => key(p, KbdShape.Dpad, icon)),
    ...FACES.map(p => key(p, KbdShape.Face)),
    ...(['back', 'start', 'l3', 'r3'] as const).map(p => key(p, KbdShape.Shoulder)),
  ]
}
