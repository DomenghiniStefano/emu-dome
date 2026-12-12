//! A two-screen frame composed as shown, on the CPU, at the console's own pixel scale: the
//! picture of a screenshot (Trello #297).
//!
//! The renderers draw the screens with [`super::compose`] on the GPU (native) or in the webview's
//! canvas; a screenshot is written from the frame the core handed over, off the emulation thread,
//! so it composes the same placements and blits them itself:
//!
//! - [`compose_native`]: the layout the user has on screen → the rectangle of each screen in a
//!   picture of whole pixels where the largest screen's pixels are the console's (no window
//!   size, no integer-scale rounding: the picture is as big as its screens, however the window
//!   shows them);
//! - [`render`]: those rectangles + the core's frame → RGBA8 pixels, each screen's picture
//!   turned as the shader turns it, nearest-neighbour (no smoothing, no screen effect), black
//!   where no screen is (the clear colour of the game's surface).
//!
//! Both are pure and unit-tested.

use super::{compose, Area, Inset, Layout, Placement, PxRect, Rect, Rotation, Scale, SourceScreen};

/// The window's proportions when the caller has none (a computer's): only [`super::Arrangement::Auto`]
/// and the custom placements read them.
const DEFAULT_WINDOW: (f32, f32) = (16.0, 9.0);
/// The longer side of the probe window, in pixels: large enough that float rounding vanishes.
const PROBE: f32 = 4096.0;
/// The most pixels of a picture (a 3DS at 10× is 4000 × 4800): a layout that asks for more is not
/// composed, the frame is saved as it is.
const MAX_PIXELS: u64 = 64 * 1024 * 1024;

/// The screens of a frame placed in a picture of `width` × `height` whole pixels.
#[derive(Debug, Clone, PartialEq)]
pub struct Composed {
    pub width: u32,
    pub height: u32,
    /// Drawn in order, the last one in front. `dst` is in picture pixels, whole numbers, inside
    /// the picture.
    pub placements: Vec<Placement>,
}

/// Places `screens` as `layout` shows them (the arrangement, gap, swap, rotation and proportions
/// of the screens settings) at the console's own pixel scale: the first screen with a size is
/// drawn at one picture pixel per frame pixel (along the picture's height, so a stretched
/// `video.aspect` keeps its stretch), and the picture is cropped to the screens. `window` only
/// gives the window's proportions, for the layouts that depend on them (`auto`, the custom and
/// phone placements); `None` is a computer's 16:9. `None` back for no screen, or for a
/// picture past [`MAX_PIXELS`] pixels.
pub fn compose_native(
    layout: &Layout,
    screens: &[SourceScreen],
    window: Option<(f32, f32)>,
) -> Option<Composed> {
    let (ww, wh) = window
        .filter(|(w, h)| w.is_finite() && h.is_finite() && *w > 0.0 && *h > 0.0)
        .unwrap_or(DEFAULT_WINDOW);
    let long = ww.max(wh);
    let area = Area {
        width: ww * PROBE / long,
        height: wh * PROBE / long,
        inset: Inset::NONE,
    };
    // Fit at any scale: the integer rounding and the stretch of «Riempi lo schermo» are the
    // window's, not the console's.
    let probe = compose(
        &Layout {
            scale: Scale::Fit,
            ..layout.clone()
        },
        screens,
        area,
    );
    // The scale of the picture: window pixels per frame pixel along the frame's height (a quarter
    // turn lays that height across the window's width).
    let k = probe.iter().find_map(|p| {
        let (own, shown) = match p.rotation {
            Rotation::None | Rotation::Flip => (p.src.h, p.dst.h),
            Rotation::Left | Rotation::Right => (p.src.w, p.dst.h),
        };
        (own > 0 && shown > 0.0).then(|| shown / own as f32)
    })?;
    if !k.is_finite() {
        return None;
    }
    let drawn = || probe.iter().filter(|p| p.dst.w > 0.0 && p.dst.h > 0.0);
    let x0 = drawn().map(|p| p.dst.x).fold(f32::INFINITY, f32::min);
    let y0 = drawn().map(|p| p.dst.y).fold(f32::INFINITY, f32::min);
    let x1 = drawn()
        .map(|p| p.dst.x + p.dst.w)
        .fold(f32::NEG_INFINITY, f32::max);
    let y1 = drawn()
        .map(|p| p.dst.y + p.dst.h)
        .fold(f32::NEG_INFINITY, f32::max);
    if !(x1 > x0 && y1 > y0) {
        return None;
    }
    let width = whole((x1 - x0) / k).max(1);
    let height = whole((y1 - y0) / k).max(1);
    if u64::from(width) * u64::from(height) > MAX_PIXELS {
        return None;
    }
    let placements = probe
        .iter()
        .filter_map(|p| {
            // Both edges rounded, so two screens that touch still touch.
            let edge = |v: f32, max: u32| whole(v).min(max);
            let left = edge((p.dst.x - x0) / k, width);
            let top = edge((p.dst.y - y0) / k, height);
            let right = edge((p.dst.x + p.dst.w - x0) / k, width);
            let bottom = edge((p.dst.y + p.dst.h - y0) / k, height);
            (right > left && bottom > top).then_some(Placement {
                dst: Rect {
                    x: left as f32,
                    y: top as f32,
                    w: (right - left) as f32,
                    h: (bottom - top) as f32,
                },
                ..*p
            })
        })
        .collect();
    Some(Composed {
        width,
        height,
        placements,
    })
}

/// A float to the nearest whole pixel, never negative.
fn whole(v: f32) -> u32 {
    // `as` saturates, and NaN is 0.
    v.round().max(0.0) as u32
}

/// The pixels of `composed`: each placement's part of the frame (`rgba`, `frame_w` × `frame_h`,
/// row after row) copied into its rectangle, turned as the placement says, the nearest source
/// pixel for each one; black (opaque) where no screen is. `None` for a frame whose buffer is not
/// its size, or a placement reaching outside it.
pub fn render(rgba: &[u8], frame_w: u32, frame_h: u32, composed: &Composed) -> Option<Vec<u8>> {
    let (fw, fh) = (frame_w as usize, frame_h as usize);
    if rgba.len() != fw.checked_mul(fh)?.checked_mul(4)? {
        return None;
    }
    let (pw, ph) = (composed.width as usize, composed.height as usize);
    let mut out = vec![0u8; pw.checked_mul(ph)?.checked_mul(4)?];
    for px in out.as_chunks_mut::<4>().0 {
        px[3] = 255;
    }
    for p in &composed.placements {
        let PxRect { x, y, w, h } = p.src;
        if w == 0
            || h == 0
            || x.checked_add(w).is_none_or(|end| end > frame_w)
            || y.checked_add(h).is_none_or(|end| end > frame_h)
        {
            return None;
        }
        let (dx0, dy0) = (p.dst.x as usize, p.dst.y as usize);
        let (dw, dh) = (p.dst.w as usize, p.dst.h as usize);
        if dx0 + dw > pw || dy0 + dh > ph {
            return None;
        }
        for row in 0..dh {
            let v = (row as f32 + 0.5) / dh as f32;
            for col in 0..dw {
                let u = (col as f32 + 0.5) / dw as f32;
                // The point of the screen's own picture this one shows (the shader's turns).
                let (su, sv) = match p.rotation {
                    Rotation::None => (u, v),
                    Rotation::Left => (1.0 - v, u),
                    Rotation::Right => (v, 1.0 - u),
                    Rotation::Flip => (1.0 - u, 1.0 - v),
                };
                let sx = x as usize + ((su * w as f32) as usize).min(w as usize - 1);
                let sy = y as usize + ((sv * h as f32) as usize).min(h as usize - 1);
                let from = (sy * fw + sx) * 4;
                let to = ((dy0 + row) * pw + dx0 + col) * 4;
                out[to..to + 4].copy_from_slice(&rgba[from..from + 4]);
            }
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::{compose_native, render, Composed};
    use crate::screens::{
        Arrangement, Aspect, Layout, Placement, PxRect, Rect, Rotation, Scale, ScreenId, Split,
    };

    fn ds() -> Vec<crate::screens::SourceScreen> {
        Split::DsStacked { gap: 0 }.screens(256, 384)
    }

    fn rect(p: &Placement) -> (u32, u32, u32, u32) {
        (
            p.dst.x as u32,
            p.dst.y as u32,
            p.dst.w as u32,
            p.dst.h as u32,
        )
    }

    /// A DS frame (256 × 384) whose top screen is pixel value 10 + x and bottom 100 + x, so a
    /// copied pixel says where it came from. Only the red channel carries it.
    fn frame() -> Vec<u8> {
        let mut rgba = vec![0u8; 256 * 384 * 4];
        for y in 0..384usize {
            for x in 0..256usize {
                let i = (y * 256 + x) * 4;
                rgba[i] = if y < 192 { 10 } else { 100 } + (x % 100) as u8;
                rgba[i + 1] = y as u8;
                rgba[i + 3] = 255;
            }
        }
        rgba
    }

    #[test]
    fn the_default_layout_is_the_core_frame() {
        let c = compose_native(&Layout::default(), &ds(), None).unwrap();
        assert_eq!((c.width, c.height), (256, 384));
        assert_eq!(c.placements.len(), 2);
        assert_eq!(rect(&c.placements[0]), (0, 0, 256, 192));
        assert_eq!(rect(&c.placements[1]), (0, 192, 256, 192));
        // Same pixels as the frame itself.
        let rgba = frame();
        assert_eq!(render(&rgba, 256, 384, &c).unwrap(), rgba);
    }

    #[test]
    fn the_window_size_and_scale_do_not_change_the_picture() {
        let want = compose_native(&Layout::default(), &ds(), None).unwrap();
        for window in [(1920.0, 1080.0), (360.0, 780.0), (300.0, 40.0)] {
            assert_eq!(
                compose_native(&Layout::default(), &ds(), Some(window)).unwrap(),
                want
            );
        }
        for scale in [Scale::Fit, Scale::Fill, Scale::Integer] {
            let layout = Layout {
                scale,
                ..Layout::default()
            };
            assert_eq!(compose_native(&layout, &ds(), None).unwrap(), want);
        }
    }

    #[test]
    fn side_by_side_with_a_gap_and_a_swap() {
        let layout = Layout {
            arrangement: Arrangement::SideBySide,
            gap: 8,
            swap: true,
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), None).unwrap();
        assert_eq!((c.width, c.height), (256 + 8 + 256, 192));
        // Swapped: the bottom screen comes first, on the left.
        assert_eq!(c.placements[0].id, ScreenId::Bottom);
        assert_eq!(rect(&c.placements[0]), (0, 0, 256, 192));
        assert_eq!(c.placements[1].id, ScreenId::Top);
        assert_eq!(rect(&c.placements[1]), (264, 0, 256, 192));
        let px = render(&frame(), 256, 384, &c).unwrap();
        let at = |x: usize, y: usize| px[(y * 520 + x) * 4..(y * 520 + x) * 4 + 4].to_vec();
        // Bottom screen's first pixel (frame row 192), then the gap (black), then the top's.
        assert_eq!(at(0, 0), vec![100, 192, 0, 255]);
        assert_eq!(at(255, 0), vec![100 + 55, 192, 0, 255]);
        assert_eq!(at(260, 100), vec![0, 0, 0, 255]);
        assert_eq!(at(264, 0), vec![10, 0, 0, 255]);
    }

    #[test]
    fn the_gap_follows_the_cores_upscale() {
        // Azahar at 2x: the gap is in the console's pixels, so 2 x 8 frame pixels.
        let screens = Split::N3dsStacked.screens(800, 960);
        let layout = Layout {
            gap: 8,
            ..Layout::default()
        };
        let c = compose_native(&layout, &screens, None).unwrap();
        assert_eq!((c.width, c.height), (800, 480 + 16 + 480));
        // The 640-wide bottom screen is centred under the top one.
        assert_eq!(rect(&c.placements[1]), (80, 496, 640, 480));
    }

    #[test]
    fn a_quarter_turn_lays_the_picture_on_its_side_and_turns_its_pixels() {
        let layout = Layout {
            rotation: Rotation::Left,
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), None).unwrap();
        assert_eq!((c.width, c.height), (384, 256));
        // Turned anticlockwise, (X, Y) -> (Y, W - X): the top screen stays first, on the left.
        let top = c.placements.iter().find(|p| p.id == ScreenId::Top).unwrap();
        let bottom = c
            .placements
            .iter()
            .find(|p| p.id == ScreenId::Bottom)
            .unwrap();
        assert_eq!(rect(top), (0, 0, 192, 256));
        assert_eq!(rect(bottom), (192, 0, 192, 256));
        let px = render(&frame(), 256, 384, &c).unwrap();
        let at = |x: usize, y: usize| px[(y * 384 + x) * 4..(y * 384 + x) * 4 + 4].to_vec();
        // The top screen's top-right frame pixel (255, 0) is the picture's top-left corner.
        assert_eq!(at(0, 0), vec![10 + 55, 0, 0, 255]);
        // Its top-left pixel (0, 0) is the bottom-left corner.
        assert_eq!(at(0, 255), vec![10, 0, 0, 255]);
        // Its bottom-left pixel (0, 191) is the corner next to it.
        assert_eq!(at(191, 255), vec![10, 191, 0, 255]);
    }

    #[test]
    fn a_right_turn_and_a_flip_are_the_other_corners() {
        let right = compose_native(
            &Layout {
                rotation: Rotation::Right,
                ..Layout::default()
            },
            &ds(),
            None,
        )
        .unwrap();
        assert_eq!((right.width, right.height), (384, 256));
        let px = render(&frame(), 256, 384, &right).unwrap();
        // Clockwise: the bottom screen leads on the left; its frame pixel (0, 383) is the picture's
        // top-left corner.
        let bottom = right
            .placements
            .iter()
            .find(|p| p.id == ScreenId::Bottom)
            .unwrap();
        assert_eq!(rect(bottom), (0, 0, 192, 256));
        assert_eq!(&px[..4], &[100, 127, 0, 255]);

        let flip = compose_native(
            &Layout {
                rotation: Rotation::Flip,
                ..Layout::default()
            },
            &ds(),
            None,
        )
        .unwrap();
        assert_eq!((flip.width, flip.height), (256, 384));
        let px = render(&frame(), 256, 384, &flip).unwrap();
        // Upside down: the frame's last pixel is the first one.
        assert_eq!(&px[..4], &[100 + 55, 127, 0, 255]);
    }

    #[test]
    fn one_screen_only_is_that_screen_at_its_size() {
        let layout = Layout {
            arrangement: Arrangement::FirstOnly,
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), None).unwrap();
        assert_eq!((c.width, c.height), (256, 192));
        assert_eq!(c.placements.len(), 1);
        let swapped = compose_native(
            &Layout {
                swap: true,
                ..layout
            },
            &ds(),
            None,
        )
        .unwrap();
        assert_eq!(swapped.placements[0].id, ScreenId::Bottom);
        assert_eq!((swapped.width, swapped.height), (256, 192));
    }

    #[test]
    fn big_and_small_keeps_the_big_screen_at_its_size() {
        let layout = Layout {
            arrangement: Arrangement::BigSmall,
            ratio: 80,
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), None).unwrap();
        // 256 is 80%: the small one is 64 wide, 48 high, top-aligned.
        assert_eq!((c.width, c.height), (256 + 64, 192));
        assert_eq!(rect(&c.placements[0]), (0, 0, 256, 192));
        assert_eq!(rect(&c.placements[1]), (256, 0, 64, 48));
    }

    #[test]
    fn a_stretched_aspect_keeps_the_height_and_stretches_the_width() {
        let layout = Layout {
            aspect: Aspect::SixteenNine,
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), None).unwrap();
        // 384 rows at 16:9.
        assert_eq!((c.width, c.height), (683, 384));
        assert_eq!(rect(&c.placements[0]), (0, 0, 683, 192));
    }

    #[test]
    fn auto_follows_the_windows_proportions() {
        let layout = Layout {
            arrangement: Arrangement::Auto,
            ..Layout::default()
        };
        let upright = compose_native(&layout, &ds(), Some((360.0, 780.0))).unwrap();
        assert_eq!((upright.width, upright.height), (256, 384));
        let across = compose_native(&layout, &ds(), Some((780.0, 360.0))).unwrap();
        assert_eq!((across.width, across.height), (512, 192));
    }

    #[test]
    fn a_custom_placement_is_cropped_to_its_screens() {
        // Fractions of the window: the top screen in the left half, the bottom one in the right
        // quarter, a third of the window's height each; the rest is empty and left out.
        let layout = Layout {
            arrangement: Arrangement::Custom(vec![
                (
                    ScreenId::Top,
                    Rect {
                        x: 0.0,
                        y: 0.0,
                        w: 0.5,
                        h: 0.5,
                    },
                ),
                (
                    ScreenId::Bottom,
                    Rect {
                        x: 0.5,
                        y: 0.0,
                        w: 0.25,
                        h: 0.5,
                    },
                ),
            ]),
            ..Layout::default()
        };
        let c = compose_native(&layout, &ds(), Some((100.0, 100.0))).unwrap();
        // The first screen drawn is the scale: 0.5 of the window is 192 rows.
        assert_eq!(c.height, 192);
        assert_eq!(rect(&c.placements[0]), (0, 0, 192, 192));
        assert_eq!(rect(&c.placements[1]), (192, 0, 96, 192));
        assert_eq!(c.width, 288);
    }

    #[test]
    fn a_layout_with_nothing_to_show_is_refused() {
        assert_eq!(compose_native(&Layout::default(), &[], None), None);
        let nothing = Layout {
            arrangement: Arrangement::Custom(Vec::new()),
            ..Layout::default()
        };
        assert_eq!(compose_native(&nothing, &ds(), None), None);
        // A frame with no size has no screens to place.
        assert_eq!(
            compose_native(&Layout::default(), &Split::Whole.screens(0, 0), None),
            None
        );
    }

    #[test]
    fn a_nonsense_window_is_the_default_one() {
        let want = compose_native(&Layout::default(), &ds(), None);
        for window in [
            (0.0, 10.0),
            (f32::NAN, 5.0),
            (-1.0, 1.0),
            (f32::INFINITY, 1.0),
        ] {
            assert_eq!(
                compose_native(&Layout::default(), &ds(), Some(window)),
                want
            );
        }
    }

    #[test]
    fn render_refuses_what_does_not_fit_the_frame() {
        let c = compose_native(&Layout::default(), &ds(), None).unwrap();
        // A buffer of the wrong size.
        assert_eq!(render(&[0; 16], 256, 384, &c), None);
        // A frame smaller than the placements' source.
        assert_eq!(render(&vec![0; 256 * 192 * 4], 256, 192, &c), None);
        let outside = Composed {
            width: 10,
            height: 10,
            placements: vec![Placement {
                id: ScreenId::Top,
                src: PxRect {
                    x: 0,
                    y: 0,
                    w: 4,
                    h: 4,
                },
                dst: Rect {
                    x: 8.0,
                    y: 0.0,
                    w: 4.0,
                    h: 4.0,
                },
                rotation: Rotation::None,
            }],
        };
        assert_eq!(render(&[0; 4 * 4 * 4], 4, 4, &outside), None);
    }

    #[test]
    fn a_screen_is_drawn_whole_even_when_its_rectangle_is_larger() {
        // A custom layout may stretch a screen: nearest-neighbour, every source pixel used.
        let c = Composed {
            width: 4,
            height: 2,
            placements: vec![Placement {
                id: ScreenId::Main,
                src: PxRect {
                    x: 0,
                    y: 0,
                    w: 2,
                    h: 1,
                },
                dst: Rect {
                    x: 0.0,
                    y: 0.0,
                    w: 4.0,
                    h: 2.0,
                },
                rotation: Rotation::None,
            }],
        };
        let rgba = [1, 0, 0, 255, 2, 0, 0, 255];
        let px = render(&rgba, 2, 1, &c).unwrap();
        let reds: Vec<u8> = px.as_chunks::<4>().0.iter().map(|p| p[0]).collect();
        assert_eq!(reds, vec![1, 1, 2, 2, 1, 1, 2, 2]);
    }
}
