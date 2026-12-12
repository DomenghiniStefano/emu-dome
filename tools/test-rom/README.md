# Test ROM

`emudome-test.gba` is a minimal GBA program written for EmuDome (see `test.s`): it checks core, video, input and
sound without using commercial games. No text, only shapes and colours (mode 3, 240 x 160, black ground).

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

- Sound (PSG, both sides, master volume 7): a steady square tone of about 440 Hz on channel 2 (50 % duty,
  volume 8, no envelope), and a click on channel 4 (noise, volume 15 falling, cut after about 31 ms)
  each time the key state changes, a press or a release, and once at start-up. Both come from the
  ROM's own code: no sample, no third-party sound.

The automatic check is `crates/emudome-core/tests/input_rom.rs`, on the real mGBA core: each key held
alone lights its box and no other, L3 and R3 (EmuDome's own keys) light nothing, the bar advances.
`cargo test -p emudome-core --test input_rom -- --ignored --nocapture` (needs `scripts/fetch-cores.ps1`,
or `EMUDOME_MGBA=<path of mgba_libretro>`). mGBA reads X, Y, L2 and R2 as turbo A, turbo B, L and R.

The sound is checked by `crates/emudome-core/tests/audio_rom.rs` (`--test audio_rom`, same way): the audio ring holds a tone near
440 Hz, and a key change brings a burst of noise within three frames.

To judge the audio path on a device: the tone must be steady, with no gap or crackle (each one is an
underrun: a game's sound would stutter the same way). Press and release a key, ideally while recording the
speaker with a second device or a loopback: the time from the press to the click in the recording, less
the one frame (about 17 ms) the ROM takes to read the key, is the input-to-sound latency.

Rebuilding it needs `binutils-arm-none-eabi`: `python3 build.py`.

Licence: GPL-3.0-or-later, like the rest of EmuDome (`LICENSE` in this folder).
