// The touch controls playing: a button's press as its behaviour says (touchPress.ts), the d-pad's
// directions, the sticks, and a short vibration on each press (`touch.thapt`). Everything a
// finger holds is let go when the controls go away (`releaseAll`).
import { ref } from 'vue'
import type { Button, TouchBehaviour, TouchStickId } from '@/emu'
import { emu } from '@/emu'
import { ignore, report } from '@/lib/errors'
import { createPresser } from './touchPress'

export function useTouchPlay(haptics: () => number) {
  const presser = createPresser((b, on) => report(emu.input(b, on)))
  /** The «hold» buttons held down now (drawn pressed). */
  const latched = ref(new Set<Button>())
  /** The directions the drawn d-pad holds. */
  let dirs: Button[] = []
  /** The sticks off the centre now, centred when everything goes. */
  const movedSticks = new Set<TouchStickId>()

  function feel() {
    const strength = haptics()
    // A vibration that fails changes nothing the player needs to know: logged only.
    if (strength > 0) ignore(emu.touch.haptic(strength), 'touch: the press did not vibrate')
  }

  function down(button: Button, behaviour: TouchBehaviour) {
    if (presser.down(button, behaviour)) feel()
    if (behaviour === 'hold') {
      const next = new Set(latched.value)
      if (presser.latched(button)) next.add(button)
      else next.delete(button)
      latched.value = next
    }
  }

  function up(button: Button, behaviour: TouchBehaviour) {
    presser.up(button, behaviour)
  }

  /** The d-pad's directions now: the new ones pressed (a press is felt), the old ones let go. */
  function setDirs(next: Button[]) {
    for (const b of dirs) if (!next.includes(b)) presser.up(b, 'tap')
    const added = next.filter(b => !dirs.includes(b))
    for (const b of added) presser.down(b, 'tap')
    dirs = next
    if (added.length > 0) feel()
  }

  function stick(id: TouchStickId, x: number, y: number) {
    if (x !== 0 || y !== 0) movedSticks.add(id)
    else movedSticks.delete(id)
    report(emu.touch.stick(id, x, y))
  }

  function releaseAll() {
    dirs = []
    presser.releaseAll()
    latched.value = new Set()
    for (const id of [...movedSticks]) stick(id, 0, 0)
  }

  return { down, up, setDirs, stick, releaseAll, latched }
}
