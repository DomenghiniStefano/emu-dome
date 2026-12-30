// The shell's ambient haze takes the colours of the cover in the foreground of the library
// (ambient.ts); elsewhere, and until a cover is known, the design's fallback spots (the
// @property initial values of --cover-1/2/3, tokens/colors.css). On a game's details the frame
// also takes that game's colour as `--game`, so the phone's bar (`bg-game-card`) is the colour of
// the details' band under it (the hero's `--game-card`, from the same colour), never the haze's
// spots sampled from the picture, and it does not change once they are read.
import { computed, ref, watch, type Ref } from 'vue'
import { ambientGame, coverColours, type CoverColours } from '@/lib/ambient'
import type { Place } from './sections'

/** The haze's inline style: the three cover colours, or nothing for the fallback spots; `game`:
 * the colour of the game whose details are shown. */
export function hazeStyle(colours: CoverColours | null, game?: string): Record<string, string> {
  return {
    ...(colours
      ? { '--cover-1': colours[0], '--cover-2': colours[1], '--cover-3': colours[2] }
      : {}),
    ...(game ? { '--game': game } : {}),
  }
}

/** `detailsColour`: the colour of the game whose details are shown, if any. */
export function useCoverHaze(section: Ref<Place>, detailsColour: () => string | undefined) {
  const spots = ref<CoverColours | null>(null)
  const foreground = () => (section.value === 'library' ? ambientGame.value : null)
  watch(
    foreground,
    async game => {
      const colours = game ? await coverColours(game) : null
      // A newer game took the foreground while the colours were read: keep its own.
      if (foreground() === game) spots.value = colours
    },
    { immediate: true },
  )
  return computed(() => hazeStyle(spots.value, detailsColour()))
}
