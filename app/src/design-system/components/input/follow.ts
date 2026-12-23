// How Input and TextArea read their text (#169): from every `input` and `compositionend`, except
// the keyboard's own composing steps (`isComposing`), whose text comes with `compositionend`.

/** Hands `set` the field's text, unless `e` is a step inside a composition. */
export function followInput(e: Event, set: (text: string) => void) {
  if (e instanceof InputEvent && e.isComposing) return
  set((e.target as HTMLInputElement | HTMLTextAreaElement).value)
}
