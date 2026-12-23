// «Adatta la copertina»'s controller steps (useCoverCrop `own`), registered from inside the Dialog:
// a scope CoverCrop registers itself sits above the Dialog's own (DialogPanel) and never sees a step.
import { defineComponent, toRef, type PropType } from 'vue'
import type { NavAction } from '@/emu'
import { useNavSection } from '@/nav'

export const CropNav = defineComponent({
  props: {
    /** The part where the steps are the crop's (the frame and its controls). */
    root: { type: Object as PropType<HTMLElement | null>, default: null },
    own: { type: Function as PropType<(action: NavAction) => boolean>, required: true },
  },
  setup(props) {
    useNavSection(toRef(props, 'root'), { own: action => props.own(action) })
    return () => null
  },
})
