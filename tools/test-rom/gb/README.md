# Game Boy / Game Boy Color test ROM

`emudome-test.gb` is a 32 KiB program written for EmuDome (see `test.asm`, RGBDS): one ROM, flagged
Game Boy Color compatible (header byte `$143` = `$80`), so a core runs it as a Game Boy or as a Game Boy
Color. No text, only shapes and colours.

- One 24 x 24 px box per key (tiles x, y of the top left corner): A 16, 5; B 12, 8; Select 4, 14;
  Start 9, 14; Right 6, 7; Left 0, 7; Up 3, 4; Down 3, 10. Grey while released. Held: its own colour on a
  Game Boy Color (A red, B yellow, Select cyan, Start green, Right white, Left orange, Up blue,
  Down magenta), dark grey on a Game Boy.
- Row 0, tiles 8 to 11: four blocks that show the model the core chose (register A at boot is `$11` on a
  Game Boy Color): coloured on a Game Boy Color, light grey on a Game Boy.
- Ground: dark blue on a Game Boy Color, white on a Game Boy.
- A bar along the bottom (tile row 17) grows one pixel column per frame, 160 frames a lap: a pause stops it,
  fast forward speeds it up.

Rebuilding needs RGBDS 1.0.4 or later (MIT, https://rgbds.gbdev.io): `./build.ps1 [-Rgbds <folder>]`,
which runs `rgbasm`, `rgblink -p 0x00` and `rgbfix -f hg -c -m ROM -t "EMUDOME GB" -p 0xFF`. The committed
ROM is byte for byte what that gives. The Nintendo logo is never written (`rgbfix` without `-v` / `-f l`):
the logo area `$104` to `$133` is empty by design.

Licence: GPL-3.0-or-later, like the rest of EmuDome (`LICENSE` in this folder).
