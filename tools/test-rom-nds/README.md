# NDS test ROM

`emudome-test.nds` is a minimal Nintendo DS program written for EmuDome (see `test.s`): it checks
the core, both screens, every key, the lid, the touch screen and the microphone without using commercial games.
No text, only shapes and colours (both screens are 256 x 192 direct-colour bitmaps).

- **Top screen**: black, one 24 x 24 box per key, dark grey while the key is released and its own
  colour while it is held. Boxes (x, y of the top left corner, colour held):

  | Key    | x, y     | Colour   |
  | ------ | -------- | -------- |
  | L      | 8, 8     | sky blue |
  | R      | 224, 8   | purple   |
  | Up     | 36, 60   | blue     |
  | Down   | 36, 116  | magenta  |
  | Left   | 8, 88    | orange   |
  | Right  | 64, 88   | white    |
  | Select | 92, 150  | cyan     |
  | Start  | 140, 150 | green    |
  | B      | 200, 116 | yellow   |
  | A      | 228, 88  | red      |
  | X      | 200, 60  | peach    |
  | Y      | 172, 88  | mint     |
  | Lid    | 116, 8   | lime     |

  The lid box is grey while the lid is open and lit while it is closed (melonDS DS closes it with
  L2 + Y, EmuDome's lid chord). The ARM7 reads X, Y and the lid (`EXTKEYIN`) and leaves them in main
  RAM for the ARM9.

  The microphone's level bar sits under the boxes, a 240 x 10 track at (8, 178), dark grey with an
  azure bar growing from its left edge: its length is the
  highest minus the lowest microphone sample of the frame (12 bits, 4095 = the whole track), so
  silence, whatever its offset, leaves it empty and blowing or noise fills it. The ARM7 reads the
  microphone the way a DS game does, as the touch controller's AUX input over SPI (control byte
  `0xE4`: channel 6, single-ended), and leaves the highest and the lowest sample in main RAM for
  the ARM9, which clears them after each frame.

- **Bottom screen**: the trail of the stylus. A 5 x 5 white dot is drawn at the touch point every
  frame the pen is down, so a stroke stays on the screen; a drag that is cut short stops where the
  pen stopped, and a pen lifted and put down again further on leaves a gap. A short touch (about
  12 frames or fewer, a tap) clears the screen and leaves one 9 x 9 yellow dot: that is how the
  trail is cleared. Where nothing is drawn the backdrop colour encodes the point being touched
  (red = x / 8, green = y / 8, blue = 16; blue 31 while the pen is up), so the touch point can be
  read anywhere the trail is not. The ARM7 reads the touch screen over SPI and leaves the point in
  main RAM, as a real DS game does.

- **Cheats**: the ARM7 takes the VBlank interrupt, as every DS game does, since an Action Replay
  (and melonDS's cheat engine) runs its codes on it; the ARM9 reads the boxes' table every frame.
  Two type-0 codes move the L box to (116, 88) (the boxes' table is the first thing in the ARM9
  program, at 0x02000004, so these addresses stay put when the code grows): `02000004 00000074` (its x) and
  `02000008 00000058` (its y).

It is a homebrew game (ARM9 offset under 0x4000): melonDS boots it directly with its built-in
BIOS and firmware and checks nothing taken from a commercial card. No logo in the header.

Rebuilding it needs the GNU Arm toolchain (`binutils-arm-none-eabi`: `arm-none-eabi-as`, `-ld`,
`-objcopy` on the PATH) and Node: `node build.mjs`. The script assembles `test.s` once for each CPU
and writes the header around the two programs. The committed ROM is what it gives with GNU Arm
Embedded Toolchain 12.2 (binutils 2.40); running it again gives the same bytes.

Automatic check, on the real melonDS DS core (each key alone lights only its box, the lid chord
lights the lid box, a dragged stylus leaves a continuous trail, a lift leaves a gap, a tap clears
the screen and leaves a dot; needs `scripts/fetch-cores.ps1`, or
`EMUDOME_MELONDS=<path of melondsds_libretro>`):

    cargo test -p emudome-core --test nds_input_rom -- --ignored --nocapture

And the microphone bar (`melonds_mic_input` `silence` leaves it empty, `blow` and `noise` fill it;
the button mode is `always`, so no key is held; `EMUDOME_SHOT_OUT=<folder>` keeps the screens):

    cargo test -p emudome-core --test nds_mic_rom -- --ignored --nocapture

And the two codes above, sent as the shell sends a game's cheats, move the L box:

    cargo test -p emudome-core --test nds_cheats_rom -- --ignored --nocapture

It covers the input, the pointer, the mapping onto the bottom screen and the core, not the webview
and not a phone. Windowless run with both screens written as PNGs:

    cargo run -p emudome-core --example headless -- cores/melondsds_libretro.dll \
        tools/test-rom-nds/emudome-test.nds --screens <prefix>

Licence: GPL-3.0-or-later, like the rest of EmuDome (`LICENSE` in this folder).
