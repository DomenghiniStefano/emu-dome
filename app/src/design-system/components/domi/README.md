# Domì

EmuDome's mascot: the dome of the mark with the console's screen as a face, in separate parts
(body, arms, face, eyes) that move on their own. Twelve actions and eight expressions. The
designer's sheet is the package's `illustrazioni/Domi.md`; the style is `domi.css` beside this
file (the package's `scenes.css`, its `ed-domi` rules, with the colours made properties).

## Markup

```html
<span class="ed-domi ed-domi--wave" style="--ed-domi-w:160px" aria-hidden="true"><i class="ed-domi__shadow"></i><span class="ed-domi__clip"><span class="ed-domi__fig"><i class="ed-domi__arm-l"></i><i class="ed-domi__arm-r"></i><i class="ed-domi__body"></i><span class="ed-domi__turn"><i class="ed-domi__keys"></i><span class="ed-domi__face"><span class="ed-domi__look"><i class="ed-domi__eye-l"></i><i class="ed-domi__eye-r"></i></span></span></span></span></span></span>
```

In EmuDome it is `<Domi :size="160" :action="DomiAction.Wave" />` (`Domi.vue`). Actions in a row:
`ed-domi--rise ed-domi--then-wave ed-domi--last-idle`; expressions `is-open is-joy is-wink is-wide
is-puzzled is-focus is-sleepy is-nap`; still `is-still` or `[data-motion="reduce"]` on an ancestor.
Optional parts: `ed-domi__halo` (two `<i>` inside, before the shadow), `ed-domi__beam` and
`ed-domi__held` (last in `__fig`), `ed-domi__zz` (last in the root).

## Colours

Every colour is a property, EmuDome's value the default (declared on `:where(.ed-domi)`, so any rule
on `.ed-domi` overrides it):

| Property | Default | What |
| --- | --- | --- |
| `--ed-domi-c1` · `--ed-domi-c2` · `--ed-domi-c3` | `#ffc847` · `#faa40f` · `#cd860c` | the body's gradient (light, middle, edge) |
| `--ed-domi-base` | `#4a2e03` | the rim under the dome |
| `--ed-domi-shine` | `rgb(255 255 255 / .42)` | the highlight on the dome |
| `--ed-domi-arm` · `--ed-domi-arm-shine` | `#ef9b0d` · `#ffc23d` | the arms, the light on the hands (drawn at 85 %) |
| `--ed-domi-ink` | `#2a1a03` | the face and the console's mark (the mark at 78 %) |
| `--ed-domi-eye` · `--ed-domi-eye-glow` | `#ffd36b` · `rgb(255 211 107 / .55)` | the pixel eyes and their glow |
| `--ed-domi-amber` | `var(--dome-500, #faa40f)` | the halo's arcs and glow (dark themes) |
| `--ed-domi-halo-light-1` · `-2` · `--ed-domi-ring-light` | `rgb(250 164 15 / .4)` · `rgb(240 150 20 / .1)` · `rgb(224 144 10 / .45)` | the halo in the light theme |
| `--ed-domi-beam-1` · `-2` · `-3` | dark `rgb(255 214 120 / .85)` · `rgb(255 200 80 / .3)` · `rgb(255 190 60 / .1)`; light `.9` · `rgb(250 170 30 / .28)` · `rgb(250 164 15 / .08)` | the beam, bottom to top |
| `--ed-domi-zz` | dark `#ffd36b`, light `#c07a06` | the «z» of sleep |
| `--ed-domi-floor` | dark `rgb(0 0 0 / .55)`, light `rgb(27 24 20 / .14)` | the shadow on the floor |

Not a property yet: the «^ ^» arcs (`is-joy`, `wave`…) and the closed eyes (`is-nap`, `sleep`) keep
the package's `#ffd36b`. They glow with a `filter: drop-shadow`, which a mask would cut, so they
stay a drawn picture.

The body, the arms and the console's mark are their package shapes used as masks, painted from the
properties: same geometry, same layers, same animations.

## Into another app

1. Copy this folder's `domi.css` (and `Domi.vue` with `domi.ts` / `variants.ts` for a Vue app).
2. Load `domi.css` once, globally.
3. Set the properties on `.ed-domi` within your app (`.my-app .ed-domi { --ed-domi-c1: …; }`).

The cross and the two keys on the front (`ed-domi__keys`) are EmuDome's sign, the console's
controls: another app hides them with `ed-domi--plain` (or `.ed-domi__keys { display: none }`).
`--dome-500` is EmuDome's amber token; without it the halo falls back to `#faa40f`.
