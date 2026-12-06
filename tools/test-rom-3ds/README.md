# 3DS test ROM

`emudome-test.3dsx` is a minimal Nintendo 3DS homebrew program written for EmuDome (see `test.s`):
it checks the core, both screens, every key, the Circle Pad, the C-stick and the touch screen
without using commercial games. No text, only shapes and colours (both screens are RGB565
framebuffers: top 400 x 240, bottom 320 x 240).

- **Top screen**: black, one 24 x 24 box per key, grey (RGB565 `0x4208`) while the key is released
  and its own colour while it is held. Boxes (x, y of the top left corner, colour held):

  | Key    | x, y     | Colour (RGB565)  |
  | ------ | -------- | ---------------- |
  | ZL     | 8, 8     | teal `0x0614`    |
  | L      | 40, 8    | sky blue `0x051F`|
  | R      | 336, 8   | purple `0xA11A`  |
  | ZR     | 368, 8   | pink `0xFB1C`    |
  | Up     | 60, 148  | blue `0x001F`    |
  | Down   | 60, 204  | magenta `0xF81F` |
  | Left   | 32, 176  | orange `0xFC00`  |
  | Right  | 88, 176  | white `0xFFFF`   |
  | Select | 164, 204 | cyan `0x07FF`    |
  | Start  | 212, 204 | green `0x07E0`   |
  | B      | 316, 204 | yellow `0xFFE0`  |
  | A      | 344, 176 | red `0xF800`     |
  | X      | 316, 148 | peach `0xFE10`   |
  | Y      | 288, 176 | mint `0x67F4`    |

  Two dials, 81 x 81: the **Circle Pad** centred on (72, 96) with a white dot, the **C-stick**
  centred on (328, 96) with a yellow dot. Each has a grey ring at the full travel (radius 38-39), a
  grey 3 x 3 mark at its centre (hidden under the dot while the stick is at rest) and a round 9 x 9
  dot where the stick is: offset = value * 36 / 154 pixels (rounded down), y up, the value kept
  within +-154 (the Circle Pad's full travel as HID gives it; the C-stick's 156 is kept at 154).
  So the dead zone and the full travel can be seen. The C-stick's ring is dark red when the
  `ir:rst` service (ZL, ZR and the C-stick) could not be opened; those then stay at rest.

- **Bottom screen**: the trail of the stylus, as in the DS test ROM. A 5 x 5 white dot is drawn at
  the touch point at every pass (about every 4 ms) while the pen is down, so a stroke stays on the
  screen; a drag that is cut short stops where the pen stopped, and a pen lifted and put down again
  further on leaves a gap. A touch shorter than 200 ms (12 frames) is a tap: it clears the screen
  and leaves one 9 x 9 yellow dot at the touch point: that is how the trail is cleared. The 10 x 10
  box in the top left corner says what the game reads: blue `0x001F` while the pen is up; while it
  is down red = x / 10 (5 bits), green = y / 4 (6 bits), blue = 16.

- **While it starts** the top screen is red; it turns black once the services are open. It stays
  red when `hid:USER` could not be opened.

How it works: a freestanding ARM11 program (no libctru, no devkitPro) that talks to the system
through raw system calls and service requests as documented on 3dbrew: `srv:` for the service
handles, `gsp::Gpu` (`AcquireRight`, `SetBufferSwap`) to show two framebuffers allocated in the
linear heap, `hid:USER`'s shared memory for the keys, the Circle Pad and the touch screen, `ir:rst`'s
for ZL, ZR and the C-stick. The 3DSX file has the extended header, an SMDH (title «EmuDome 3DS
test», a ring-and-dot icon) and no relocations: `test.s` is linked at the addresses where the 3DSX
loader puts its segments. It is homebrew, not encrypted, and needs no system file: Azahar's
built-in services run it.

Rebuilding it needs the GNU Arm toolchain (`arm-none-eabi-as`, `-ld`, `-objcopy` on the PATH) and
Node: `node build.mjs`. The committed file is what it gives with GNU Arm Embedded Toolchain 12.2
(binutils 2.40); running it again gives the same bytes.

EmuDome's library takes it as a 3DS game keyed by the SHA-1 of the file (`3ds:<40 hex>`), titled
«EmuDome 3DS test» with the SMDH's icon (`crates/emudome-core/src/library/tests.rs`). Azahar
2126.2 opens `.3dsx`; as for every `.3dsx` (title ID 0) EmuDome refuses state loads and rewind on
Vulkan and keeps Azahar's disk shader cache on (`core_profile.rs`, `StateLoadBlock`).

Checked on the real core, on Windows, by `crates/emudome-core/tests/n3ds_input_rom.rs` (Azahar's
software renderer; the core is EmuDome's build, `./scripts/fetch-cores.ps1 -Cores azahar` or
`EMUDOME_AZAHAR=<path of azahar_libretro>`): `cargo test -p emudome-core --test n3ds_input_rom --
--ignored --nocapture`. Each of the 14 keys lights its own box only, the Circle Pad and the C-stick
move their dots 34 to 37 pixels to each side (the full travel) and back, the stylus is read at the
point touched (within one unit), a drag leaves a continuous trail, a lift a gap, a short tap clears
it and leaves one 9 x 9 dot. Also `cargo run -p emudome-core --example headless -- cores\azahar_libretro.dll
tools/test-rom-3ds/emudome-test.3dsx`: 60.5 frames/s at 1x.

Licence: GPL-3.0-or-later, like the rest of EmuDome (`LICENSE` in this folder).
