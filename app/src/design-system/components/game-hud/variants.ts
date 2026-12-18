// Kit «GameHud» (`.ed-hud`, bundle.css 804-806): the few things EmuDome writes over the game. Laid
// over the game's rectangle (not the screen's, so on the phone they never sit under the touch
// controls), 16 · 16 · 48 from its edge (`--d-hud-edge`); nothing in it takes the pointer.
export const HUD = 'pointer-events-none absolute inset-0 p-(--d-hud-edge) font-sans'
// The indicators: Badges over the cover, top left, 4 apart (TV 8, scaled), tabular figures.
export const HUD_ROW = 'flex flex-wrap items-center gap-(--d-hud-gap) tabular-nums'
// Speed and pause are announced when they change; the frames per second stay out of it.
// Its own box (never `display: contents`, which some engines strip of its role), in the row.
export const HUD_STATUS = 'inline-flex flex-wrap items-center gap-(--d-hud-gap)'
// The quick menu's hint: a Snackbar over the game, top centre, at the indicators' height. The
// caller decides whether it shows: on the phone only with a keyboard or a controller (frames
// r05-g06-suggerimento-del-menu-rapido-p; the Kit README says never on the phone).
export const HUD_HINT = 'absolute inset-x-(--d-hud-edge) top-(--d-hud-edge) flex justify-center'
// Its keys, one after the other with «o» between them.
export const HUD_KEYS = 'inline-flex items-center gap-(--d-hud-gap)'
