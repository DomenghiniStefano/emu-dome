# Design system v2.1: one design system

**Card:** Trello #29 (Ridisegno 29, the end of the coexistence)

## What it is

`app/src/design-system/` is the Kit's design system (DS v2.1), under the Kit's own names: the components' `ed-`
`data-slot`, the density variables `--d-*` (`tokens/density.css`), the Kit's token names. Every screen is written on
it. Its map is `app/src/design-system/README.md`; the rules are `docs/frontend-conventions.md`.

## The coexistence, and its end

While the screens moved to the Kit one by one, the design system they used before (the one
`2026-11-18-design-system-foundations.md` and `2026-11-23-design-system-folder.md` describe) stayed beside it in
`app/src/design-system-legacy/`, with its own tokens under a `legacy-` prefix, its own Kit page (`#kit-legacy`) and an
ESLint boundary between the two. Once no screen imported it, it was deleted whole:

- the mark moved to `design-system/brand/`; the defaults Tailwind took from the old tokens (`--default-transition-*`)
  are the Kit's (`tokens/motion.css`: `duration-fast`, `ease-out`);
- the ESLint boundary went; `scripts/scan-conventions.mjs`'s `legacy-free` refuses the old folder's path and any
  `legacy-` name anywhere in `app/src`, CSS included, and its other rules exempt only `design-system/components/`;
- `design-system/index.css` has `@source` over all of `app/src` (minus `i18n/` and `generated/`), so a class used
  only by a screen is always generated;
- the headless scripts (`scripts/headless/kit-nav.mjs`, the `kit-*` scenarios of `screens/drive.mjs`) open `#kit`.

The two older specs stay as a record of their time; their paths are those of the old design system.
