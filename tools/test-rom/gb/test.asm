; EmuDome Game Boy / Game Boy Color input test ROM (RGBDS).
; No text and no Nintendo material: the header logo area is left empty.
;
; Screen 160 x 144 = 20 x 18 tiles, background layer only.
;  - one 3 x 3 tile (24 x 24 px) box per key; grey while released, its own colour (Game Boy
;    Color) or dark grey (Game Boy) while held;
;  - row 0, tiles 8 to 11: four blocks showing the model the core chose (A = $11 at boot is a
;    Game Boy Color: four coloured blocks; otherwise four light grey blocks);
;  - row 17: a bar that grows one pixel column per frame, 160 frames a lap.
; Boxes are redrawn only when the input changes; the bar is drawn every frame.

DEF JOYP EQU $FF00
DEF LCDC EQU $FF40
DEF LY   EQU $FF44
DEF BGP  EQU $FF47
DEF VBK  EQU $FF4F
DEF BCPS EQU $FF68
DEF BCPD EQU $FF69

; Tiles: 0 blank (index 0), 1 solid index 1, 2 solid index 2, 4..23 the bar's 20 tiles.
DEF TILE_BLANK    EQU 0
DEF TILE_RELEASED EQU 1
DEF TILE_PRESSED  EQU 2
DEF TILE_BAR      EQU 4

DEF MAP EQU $9800
; Box top left corners as map addresses: tile x, tile y.
DEF MAP_A      EQU MAP + 5 * 32 + 16
DEF MAP_B      EQU MAP + 8 * 32 + 12
DEF MAP_SELECT EQU MAP + 14 * 32 + 4
DEF MAP_START  EQU MAP + 14 * 32 + 9
DEF MAP_RIGHT  EQU MAP + 7 * 32 + 6
DEF MAP_LEFT   EQU MAP + 7 * 32 + 0
DEF MAP_UP     EQU MAP + 4 * 32 + 3
DEF MAP_DOWN   EQU MAP + 10 * 32 + 3

SECTION "Vars", WRAM0
wCgb:   ds 1 ; 1 when booted as a Game Boy Color
wState: ds 1 ; bit 0 A, 1 B, 2 Select, 3 Start, 4 Right, 5 Left, 6 Up, 7 Down; 1 = held
wBar:   ds 1 ; next bar column, 0 to 159

SECTION "Entry", ROM0[$100]
    nop
    jp Start

; Header ($104 to $14F): rgbfix fills it, except the logo area, which stays empty.
SECTION "Header", ROM0[$104]
    ds $150 - $104, 0

SECTION "Main", ROM0[$150]

; Draws the box at hl (3 x 3 tiles) with the value in e. Keeps d and e.
FillBox:
    ld b, 3
.row:
    ld c, 3
    push hl
.col:
    ld a, e
    ld [hl+], a
    dec c
    jr nz, .col
    pop hl
    ld a, l
    add 32
    ld l, a
    jr nc, .same
    inc h
.same:
    dec b
    jr nz, .row
    ret

MACRO DrawBox ; \1 key bit, \2 map address; state in d
    ld e, TILE_RELEASED
    bit \1, d
    jr z, .skip\@
    ld e, TILE_PRESSED
.skip\@:
    ld hl, \2
    call FillBox
ENDM

MACRO AttrBox ; \1 palette, \2 map address
    ld e, \1
    ld hl, \2
    call FillBox
ENDM

; Redraws the eight boxes from the state in d.
DrawAll:
    DrawBox 0, MAP_A
    DrawBox 1, MAP_B
    DrawBox 2, MAP_SELECT
    DrawBox 3, MAP_START
    DrawBox 4, MAP_RIGHT
    DrawBox 5, MAP_LEFT
    DrawBox 6, MAP_UP
    DrawBox 7, MAP_DOWN
    ret

; Clears hl..hl+bc-1 to zero.
ClearMem:
    xor a
.loop:
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, ClearMem
    ret

; Returns the keys held in a, in wState's layout.
ReadJoy:
    ld a, $20 ; direction keys
    ldh [JOYP], a
    ldh a, [JOYP]
    ldh a, [JOYP]
    ldh a, [JOYP]
    cpl
    and $0F
    swap a
    ld b, a
    ld a, $10 ; buttons
    ldh [JOYP], a
    ldh a, [JOYP]
    ldh a, [JOYP]
    ldh a, [JOYP]
    cpl
    and $0F
    or b
    ld b, a
    ld a, $30
    ldh [JOYP], a
    ld a, b
    ret

; Adds one pixel column to the bar; clears it when a lap starts.
UpdateBar:
    ld a, [wBar]
    or a
    jr nz, .draw
    ld hl, $8000 + TILE_BAR * 16
    ld bc, 20 * 16
    call ClearMem
.draw:
    ld a, [wBar]
    ld c, a
    srl a
    srl a
    srl a ; tile of this column
    ld l, a
    ld h, 0
    add hl, hl
    add hl, hl
    add hl, hl
    add hl, hl
    ld de, $8000 + TILE_BAR * 16
    add hl, de
    ld a, c
    and 7
    ld b, a
    ld a, $80
    inc b
.shift:
    dec b
    jr z, .masked
    srl a
    jr .shift
.masked:
    ld e, a
    ld b, 8
.rows:
    ld a, [hl]
    or e
    ld [hl+], a
    ld a, [hl]
    or e
    ld [hl+], a
    dec b
    jr nz, .rows
    ld a, c
    inc a
    cp 160
    jr c, .keep
    xor a
.keep:
    ld [wBar], a
    ret

Start:
    ld b, a ; A at boot: $11 on a Game Boy Color or Advance, $01 on a Game Boy
    di
    ld sp, $FFFE
.vblank:
    ldh a, [LY]
    cp 144
    jr c, .vblank
    xor a
    ldh [LCDC], a ; LCD off, safe in vblank
    ld [wState], a
    ld [wBar], a
    ldh [VBK], a
    ld a, b
    cp $11
    ld a, 0
    jr nz, .model
    inc a
.model:
    ld [wCgb], a

    ; Video memory: everything blank, then the two solid tiles.
    ld hl, $8000
    ld bc, $2000
    call ClearMem
    ld hl, $8000 + TILE_RELEASED * 16
    ld b, 8
.solid1:
    ld a, $FF
    ld [hl+], a
    xor a
    ld [hl+], a
    dec b
    jr nz, .solid1
    ld b, 8
.solid2:
    xor a
    ld [hl+], a
    ld a, $FF
    ld [hl+], a
    dec b
    jr nz, .solid2

    ; The bar's tiles in its row.
    ld hl, MAP + 17 * 32
    ld b, 20
    ld a, TILE_BAR
.bar:
    ld [hl+], a
    inc a
    dec b
    jr nz, .bar

    ; The boxes, released.
    ld d, 0
    call DrawAll

    ; The model blocks.
    ld a, [wCgb]
    or a
    ld a, TILE_RELEASED
    jr z, .block
    ld a, TILE_PRESSED
.block:
    ld hl, MAP + 8
    ld [hl+], a
    ld [hl+], a
    ld [hl+], a
    ld [hl], a

    ld a, [wCgb]
    or a
    jr z, .dmg

    ; Game Boy Color: a palette per box in the second bank's attributes, then the palettes.
    ld a, 1
    ldh [VBK], a
    AttrBox 0, MAP_A
    AttrBox 1, MAP_B
    AttrBox 2, MAP_SELECT
    AttrBox 3, MAP_START
    AttrBox 4, MAP_RIGHT
    AttrBox 5, MAP_LEFT
    AttrBox 6, MAP_UP
    AttrBox 7, MAP_DOWN
    ld hl, MAP + 8 ; the four model blocks take palettes 0 to 3
    xor a
.blockattr:
    ld [hl+], a
    inc a
    cp 4
    jr nz, .blockattr
    xor a
    ldh [VBK], a
    ld a, $80 ; palette 0 colour 0, auto increment
    ldh [BCPS], a
    ld hl, Palettes
    ld b, 64
.pal:
    ld a, [hl+]
    ldh [BCPD], a
    dec b
    jr nz, .pal
    jr .on
.dmg:
    ld a, %11100100 ; index 0 white, 1 light grey, 2 dark grey, 3 black
    ldh [BGP], a
.on:
    ld a, $91 ; LCD on, background on, tile data at $8000, map at $9800
    ldh [LCDC], a

.frame:
    ldh a, [LY]
    cp 144
    jr nc, .frame ; wait for the picture to start
.wait:
    ldh a, [LY]
    cp 144
    jr c, .wait ; wait for the vertical blank
    call UpdateBar
    call ReadJoy
    ld hl, wState
    cp [hl]
    jr z, .frame
    ld [hl], a
    ld d, a
    call DrawAll
    jr .frame

; Game Boy Color palettes, one per key in wState's order. Colours are 5-bit BGR:
; 0 ground, 1 released grey, 2 the key's colour, 3 white (the bar).
MACRO Palette ; \1 colour of the key
    dw $2800, $4210, \1, $7FFF
ENDM
Palettes:
    Palette $001F ; A red
    Palette $03FF ; B yellow
    Palette $7FE0 ; Select cyan
    Palette $03E0 ; Start green
    Palette $7FFF ; Right white
    Palette $01FF ; Left orange
    Palette $7C00 ; Up blue
    Palette $7C1F ; Down magenta
