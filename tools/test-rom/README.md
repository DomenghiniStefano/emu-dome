# Test ROM

`emudome-test.gba` is a minimal GBA program written for EmuDome (see `test.s`): it checks core, video and
input without using commercial games. No text, only shapes and colours (mode 3, 240 x 160, black ground).

- One 24 x 24 box per key, dark grey while the key is released and its own colour while it is held.
  Boxes (x, y of the top left corner, colour held):

  | Key    | x, y     | Colour   |
  | ------ | -------- | -------- |
  | L      | 8, 8     | sky blue |
  | R      | 208, 8   | purple   |
  | Up     | 36, 50   | blue     |
  | Down   | 36, 106  | magenta  |
  | Left   | 10, 78   | orange   |
  | Right  | 62, 78   | white    |
  | Select | 90, 100  | cyan     |
  | Start  | 126, 100 | green    |
  | B      | 172, 100 | yellow   |
  | A      | 204, 76  | red      |

- A bar along the bottom (y 148 to 155) grows one pixel column per frame, 240 frames a lap, then starts
  again: a pause stops it, fast forward speeds it up, rewind runs it backwards.

The automatic check is `crates/emudome-core/tests/input_rom.rs`, on the real mGBA core: each key held
alone lights its box and no other, L3 and R3 (EmuDome's own keys) light nothing, the bar advances.
`cargo test -p emudome-core --test input_rom -- --ignored --nocapture` (needs `scripts/fetch-cores.ps1`,
or `EMUDOME_MGBA=<path of mgba_libretro>`). mGBA reads X, Y, L2 and R2 as turbo A, turbo B, L and R.

Rebuilding it needs `binutils-arm-none-eabi`: `python3 build.py`.

Licence: GPL-3.0-or-later, like the rest of EmuDome (`LICENSE` in this folder).
