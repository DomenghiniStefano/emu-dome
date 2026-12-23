//! Covers made from the user's own image or from a screenshot (Trello #85, L12 «Adatta la
//! copertina»). Never downloaded: the source is a file the user picked or a screenshot taken on
//! this device (docs/decisions.md, «Covers»).
//!
//! Every such cover is one normalized copy: the library's 4:5 portrait, [`COVER_WIDTH`] ×
//! [`COVER_HEIGHT`], written again as a JPEG (quality [`JPEG_QUALITY`]), so nothing of the
//! source file survives but its pixels (no EXIF, no GPS, no colour profile, no comment).
//!
//! The interface decides what the cover shows, as a [`CoverView`]: the rectangle of the source,
//! in source pixels, that the 4:5 frame shows. It may reach past the image (the whole image
//! «Intera», smaller than the frame); there, the frame shows the same image filling it,
//! enlarged, blurred and dimmed ([`backdrop`]), as the interface's preview does.
//!
//! The source is untrusted input: at most [`MAX_SOURCE_BYTES`], [`MAX_SIDE`] pixels a side, and
//! PNG, JPEG or WebP only (the only codecs compiled in). A JPEG or WebP turned by its EXIF
//! orientation is turned here too, as the webview shows it.

use std::io::Cursor;

use image::imageops::{self, FilterType};
use image::{DynamicImage, ImageDecoder, ImageReader, Limits, RgbImage, RgbaImage};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::{ErrorCode, ImageProblem};

/// Width of every cover EmuDome writes.
pub const COVER_WIDTH: u32 = 720;
/// Height of every cover EmuDome writes (4:5 with [`COVER_WIDTH`]). Covers written before at
/// 600 × 900 (2:3) stay on disk as they are: the interface shows them centre-cropped to 4:5.
pub const COVER_HEIGHT: u32 = 900;
/// Largest source file accepted.
pub const MAX_SOURCE_BYTES: u64 = 16 * 1024 * 1024;
/// Largest side of a source image, in pixels.
pub const MAX_SIDE: u32 = 8192;
/// JPEG quality of the written cover.
pub const JPEG_QUALITY: u8 = 90;
/// The backdrop's brightness, 1 = unchanged: the preview's `game-scrim` veil (black at 60%,
/// app/src/design-system-legacy/tokens/colors.css) over the blurred image leaves 40%.
const BACKDROP_BRIGHTNESS: f32 = 0.4;
/// The backdrop is blurred at this size, then enlarged.
const BACKDROP_SMALL: (u32, u32) = (60, 75);
/// The backdrop's blur at [`BACKDROP_SMALL`], in its pixels: about the preview's `blur-dim`
/// (8 px on a 168 px wide cover, `cover-hero`), 5% of the width.
const BACKDROP_SIGMA: f32 = 3.0;
/// How far a view's shape may be from 4:5 (rounding in the interface).
const SHAPE_TOLERANCE: f64 = 0.01;
/// How much larger than the image a view may be (the interface's smallest zoom is far above).
const MAX_VIEW_SCALE: f64 = 16.0;

/// The part of the source the cover shows, in source pixels: `x`, `y` its top left corner,
/// `width` × `height` 4:5. It may start before 0 or end past the image. TypeScript: `CoverView`
/// (generated).
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct CoverView {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// `coverInvalid` for `problem`; the technical `detail` goes to the log only.
pub fn invalid(problem: ImageProblem, detail: impl std::fmt::Display) -> ErrorCode {
    log::warn!("cover image refused ({problem:?}): {detail}");
    ErrorCode::CoverInvalid { reason: problem }
}

/// An image the decoder refused: over its limits, else not an image it reads.
fn undecodable(e: &image::ImageError) -> ErrorCode {
    let problem = if matches!(e, image::ImageError::Limits(_)) {
        ImageProblem::TooLarge
    } else {
        ImageProblem::Format
    };
    invalid(problem, e)
}

/// Decodes a source image within the limits, turned by its EXIF orientation.
pub fn decode(bytes: &[u8]) -> Result<RgbaImage, ErrorCode> {
    if u64::try_from(bytes.len()).unwrap_or(u64::MAX) > MAX_SOURCE_BYTES {
        return Err(invalid(
            ImageProblem::TooLarge,
            format!("{} bytes, limit {MAX_SOURCE_BYTES}", bytes.len()),
        ));
    }
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|e| invalid(ImageProblem::Format, e))?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(u64::from(MAX_SIDE) * u64::from(MAX_SIDE) * 4 + (32 << 20));
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|e| undecodable(&e))?;
    let (w, h) = decoder.dimensions();
    if w == 0 || h == 0 {
        return Err(invalid(ImageProblem::Format, format!("{w}×{h}")));
    }
    if w > MAX_SIDE || h > MAX_SIDE {
        return Err(invalid(
            ImageProblem::TooLarge,
            format!("{w}×{h}, limit {MAX_SIDE} a side"),
        ));
    }
    let orientation = decoder.orientation().map_err(|e| undecodable(&e))?;
    let mut image = DynamicImage::from_decoder(decoder).map_err(|e| undecodable(&e))?;
    image.apply_orientation(orientation);
    Ok(image.into_rgba8())
}

/// The size of a source image as shown (after its EXIF orientation).
pub fn dimensions(bytes: &[u8]) -> Result<(u32, u32), ErrorCode> {
    decode(bytes).map(|image| image.dimensions())
}

/// Whether `view` can be drawn from a `width` × `height` image.
fn check_view(view: &CoverView, width: u32, height: u32) -> Result<(), ErrorCode> {
    let values = [view.x, view.y, view.width, view.height];
    if values.iter().any(|v| !v.is_finite()) || view.width <= 0.0 || view.height <= 0.0 {
        return Err(invalid(ImageProblem::Other, format!("view {view:?}")));
    }
    let shape = view.width / view.height;
    let wanted = f64::from(COVER_WIDTH) / f64::from(COVER_HEIGHT);
    if (shape - wanted).abs() > wanted * SHAPE_TOLERANCE {
        return Err(invalid(
            ImageProblem::Other,
            format!("view {view:?} is not 4:5"),
        ));
    }
    let largest = f64::from(width.max(height)) * MAX_VIEW_SCALE;
    if view.height > largest || view.x.abs() > largest || view.y.abs() > largest {
        return Err(invalid(
            ImageProblem::Other,
            format!("view {view:?} far from a {width}×{height} image"),
        ));
    }
    Ok(())
}

/// The image filling the 4:5 frame (its middle, cropped), enlarged, blurred and dimmed: what
/// shows where the view reaches past the image.
fn backdrop(source: &RgbaImage) -> RgbaImage {
    let (w, h) = source.dimensions();
    let wanted = f64::from(COVER_WIDTH) / f64::from(COVER_HEIGHT);
    let (cw, ch) = if f64::from(w) / f64::from(h) > wanted {
        (((f64::from(h) * wanted).round() as u32).clamp(1, w), h)
    } else {
        (w, ((f64::from(w) / wanted).round() as u32).clamp(1, h))
    };
    let middle = imageops::crop_imm(source, (w - cw) / 2, (h - ch) / 2, cw, ch).to_image();
    let small = imageops::resize(
        &middle,
        BACKDROP_SMALL.0,
        BACKDROP_SMALL.1,
        FilterType::Triangle,
    );
    let mut small = imageops::blur(&small, BACKDROP_SIGMA);
    for pixel in small.pixels_mut() {
        for c in &mut pixel.0[..3] {
            *c = (f32::from(*c) * BACKDROP_BRIGHTNESS).round() as u8;
        }
        pixel.0[3] = 255;
    }
    imageops::resize(&small, COVER_WIDTH, COVER_HEIGHT, FilterType::Triangle)
}

/// The cover of `source` showing `view`, [`COVER_WIDTH`] × [`COVER_HEIGHT`].
pub fn render(source: &RgbaImage, view: CoverView) -> Result<RgbImage, ErrorCode> {
    let (w, h) = source.dimensions();
    check_view(&view, w, h)?;
    let mut cover = backdrop(source);
    let sx = f64::from(COVER_WIDTH) / view.width;
    let sy = f64::from(COVER_HEIGHT) / view.height;
    // The part of the image inside the view, in source pixels.
    let ix0 = view.x.max(0.0);
    let iy0 = view.y.max(0.0);
    let ix1 = (view.x + view.width).min(f64::from(w));
    let iy1 = (view.y + view.height).min(f64::from(h));
    // Where it lands on the cover.
    let dx0 = ((ix0 - view.x) * sx)
        .round()
        .clamp(0.0, f64::from(COVER_WIDTH));
    let dy0 = ((iy0 - view.y) * sy)
        .round()
        .clamp(0.0, f64::from(COVER_HEIGHT));
    let dx1 = ((ix1 - view.x) * sx)
        .round()
        .clamp(0.0, f64::from(COVER_WIDTH));
    let dy1 = ((iy1 - view.y) * sy)
        .round()
        .clamp(0.0, f64::from(COVER_HEIGHT));
    if ix1 > ix0 && iy1 > iy0 && dx1 > dx0 && dy1 > dy0 {
        let sx0 = ix0.floor() as u32;
        let sy0 = iy0.floor() as u32;
        let sx1 = (ix1.ceil() as u32).clamp(sx0 + 1, w);
        let sy1 = (iy1.ceil() as u32).clamp(sy0 + 1, h);
        let part = imageops::crop_imm(source, sx0, sy0, sx1 - sx0, sy1 - sy0).to_image();
        let part = imageops::resize(
            &part,
            (dx1 - dx0) as u32,
            (dy1 - dy0) as u32,
            FilterType::CatmullRom,
        );
        imageops::overlay(&mut cover, &part, dx0 as i64, dy0 as i64);
    }
    Ok(DynamicImage::ImageRgba8(cover).into_rgb8())
}

/// The cover as a JPEG: no metadata of any kind.
pub fn encode(cover: &RgbImage) -> Result<Vec<u8>, ErrorCode> {
    let mut bytes = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, JPEG_QUALITY)
        .encode_image(cover)
        .map_err(|e| invalid(ImageProblem::Other, e))?;
    Ok(bytes)
}

/// The normalized cover of the source `bytes` showing `view`, as JPEG bytes.
pub fn make(bytes: &[u8], view: CoverView) -> Result<Vec<u8>, ErrorCode> {
    let source = decode(bytes)?;
    encode(&render(&source, view)?)
}

/// Longest side of a background's thumbnail, in pixels (the Settings tile is far smaller).
pub const THUMB_SIDE: u32 = 320;

/// The size of a thumbnail of a `width` × `height` image: its longer side at most [`THUMB_SIDE`],
/// the shape kept, never enlarged.
pub fn thumb_size(width: u32, height: u32) -> (u32, u32) {
    let long = width.max(height);
    if long <= THUMB_SIDE || long == 0 {
        return (width.max(1), height.max(1));
    }
    let scale = |side: u32| {
        let fitted = u64::from(side) * u64::from(THUMB_SIDE) / u64::from(long);
        u32::try_from(fitted).unwrap_or(THUMB_SIDE).max(1)
    };
    (scale(width), scale(height))
}

/// A thumbnail of the source `bytes`, as JPEG bytes (`thumb_size`): what the Settings tile draws
/// instead of the whole image. Alpha is dropped, as the cover does.
pub fn thumbnail(bytes: &[u8]) -> Result<Vec<u8>, ErrorCode> {
    let source = decode(bytes)?;
    let (width, height) = thumb_size(source.width(), source.height());
    let small = imageops::resize(&source, width, height, FilterType::Triangle);
    encode(&DynamicImage::ImageRgba8(small).into_rgb8())
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use image::{ImageFormat, Rgba, RgbaImage};

    use super::{decode, dimensions, encode, make, CoverView, COVER_HEIGHT, COVER_WIDTH, MAX_SIDE};
    use crate::{ErrorCode, ImageProblem};

    /// `w` × `h`, red on the left half and blue on the right.
    fn halves(w: u32, h: u32) -> RgbaImage {
        RgbaImage::from_fn(w, h, |x, _| {
            if x < w / 2 {
                Rgba([255, 0, 0, 255])
            } else {
                Rgba([0, 0, 255, 255])
            }
        })
    }

    fn encoded(image: &RgbaImage, format: ImageFormat) -> Vec<u8> {
        let mut bytes = Cursor::new(Vec::new());
        image.write_to(&mut bytes, format).unwrap();
        bytes.into_inner()
    }

    fn pixel(jpeg: &[u8], x: u32, y: u32) -> [u8; 3] {
        let image = image::load_from_memory(jpeg).unwrap().into_rgb8();
        assert_eq!(image.dimensions(), (COVER_WIDTH, COVER_HEIGHT));
        image.get_pixel(x, y).0
    }

    fn is_red(p: [u8; 3]) -> bool {
        p[0] > 220 && p[1] < 40 && p[2] < 40
    }

    fn is_blue(p: [u8; 3]) -> bool {
        p[2] > 220 && p[0] < 40 && p[1] < 40
    }

    fn invalid(result: Result<impl std::fmt::Debug, ErrorCode>) -> bool {
        matches!(result, Err(ErrorCode::CoverInvalid { .. }))
    }

    /// The reason a refused image is refused for.
    fn reason(result: Result<impl std::fmt::Debug, ErrorCode>) -> Option<ImageProblem> {
        match result {
            Err(ErrorCode::CoverInvalid { reason }) => Some(reason),
            Ok(_) | Err(_) => None,
        }
    }

    #[test]
    fn the_whole_image_sits_on_its_own_blurred_backdrop() {
        // A 3:2 screenshot, whole: 300 wide, the 4:5 view 375 high around it.
        let png = encoded(&halves(300, 200), ImageFormat::Png);
        let view = CoverView {
            x: 0.0,
            y: -87.5,
            width: 300.0,
            height: 375.0,
        };
        let cover = make(&png, view).unwrap();
        assert!(cover.starts_with(&[0xFF, 0xD8, 0xFF]), "a JPEG");
        // The image fills the middle band, 720 × 480 from y 210.
        assert!(is_red(pixel(&cover, 180, 450)));
        assert!(is_blue(pixel(&cover, 540, 450)));
        // Above it, the backdrop: the same colours, dimmed.
        let above = pixel(&cover, 100, 60);
        assert!(above[0] < 160 && above[0] > 30, "{above:?}");
        assert!(!is_red(above) && !is_blue(above));
    }

    #[test]
    fn a_view_inside_the_image_crops_it() {
        let png = encoded(&halves(400, 200), ImageFormat::Png);
        // The left 4:5 part: only red.
        let view = CoverView {
            x: 0.0,
            y: 0.0,
            width: 160.0,
            height: 200.0,
        };
        let cover = make(&png, view).unwrap();
        for (x, y) in [(5, 5), (360, 450), (714, 894)] {
            assert!(is_red(pixel(&cover, x, y)), "{x},{y}");
        }
    }

    #[test]
    fn jpeg_and_webp_sources_are_read_and_no_metadata_is_written() {
        let image = halves(240, 300);
        let view = CoverView {
            x: 0.0,
            y: 0.0,
            width: 240.0,
            height: 300.0,
        };
        for format in [ImageFormat::Jpeg, ImageFormat::WebP] {
            let source = if format == ImageFormat::Jpeg {
                let rgb = image::DynamicImage::ImageRgba8(image.clone()).into_rgb8();
                let mut bytes = Cursor::new(Vec::new());
                rgb.write_to(&mut bytes, format).unwrap();
                bytes.into_inner()
            } else {
                encoded(&image, format)
            };
            assert_eq!(dimensions(&source).unwrap(), (240, 300), "{format:?}");
            let cover = make(&source, view).unwrap();
            assert!(is_red(pixel(&cover, 180, 450)), "{format:?}");
            assert!(is_blue(pixel(&cover, 540, 450)), "{format:?}");
            for marker in [&b"Exif"[..], b"ICC_PROFILE", b"http://ns.adobe.com"] {
                assert!(
                    !cover.windows(marker.len()).any(|w| w == marker),
                    "{format:?}"
                );
            }
        }
    }

    #[test]
    fn refuses_what_is_not_a_usable_image_or_view() {
        // Each refusal says why, as the interface words it (Trello #128).
        assert_eq!(
            reason(decode(b"not an image at all")),
            Some(ImageProblem::Format)
        );
        // A GIF is not one of the codecs compiled in.
        assert_eq!(
            reason(decode(b"GIF89a\x01\x00\x01\x00\x00\x00\x00;")),
            Some(ImageProblem::Format)
        );
        let too_wide = encoded(
            &RgbaImage::from_pixel(MAX_SIDE + 1, 1, Rgba([0, 0, 0, 255])),
            ImageFormat::Png,
        );
        assert_eq!(reason(decode(&too_wide)), Some(ImageProblem::TooLarge));
        assert_eq!(
            reason(decode(&vec![0u8; 16 * 1024 * 1024 + 1])),
            Some(ImageProblem::TooLarge)
        );
        let png = encoded(&halves(30, 20), ImageFormat::Png);
        let view = |x: f64, y: f64, width: f64, height: f64| CoverView {
            x,
            y,
            width,
            height,
        };
        for bad in [
            view(0.0, 0.0, 20.0, 20.0),
            view(0.0, 0.0, 0.0, 0.0),
            // The old 2:3 frame is no cover's shape any more.
            view(0.0, 0.0, 20.0, 30.0),
            view(f64::NAN, 0.0, 24.0, 30.0),
            view(0.0, 0.0, f64::INFINITY, 30.0),
            view(0.0, 0.0, 2400.0, 3000.0),
            view(1.0e6, 0.0, 24.0, 30.0),
        ] {
            assert!(invalid(make(&png, bad)), "{bad:?}");
        }
        // A view past the image is the backdrop alone, not an error.
        let cover = make(&png, view(40.0, 0.0, 24.0, 30.0)).unwrap();
        assert!(!is_red(pixel(&cover, 360, 450)));
    }

    #[test]
    fn an_old_2_3_cover_decodes_and_frames_a_new_4_5_cover() {
        // A cover written before the 4:5 frame: 600 × 900, EmuDome's own JPEG. This proves the
        // Rust side only: such a file still decodes at its own size, and framed 4:5 it can be the
        // source of a new 720 × 900 cover. How the interface shows it (centre-cropped to 4:5, the
        // cover's `object-cover`) is not tested here; nothing in Rust rewrites the old file.
        let old = encode(&image::DynamicImage::ImageRgba8(halves(600, 900)).into_rgb8()).unwrap();
        assert_eq!(dimensions(&old).unwrap(), (600, 900));
        let middle = CoverView {
            x: 0.0,
            y: 75.0,
            width: 600.0,
            height: 750.0,
        };
        let cover = make(&old, middle).unwrap();
        assert!(is_red(pixel(&cover, 180, 450)));
        assert!(is_blue(pixel(&cover, 540, 450)));
    }
}

#[cfg(test)]
mod thumb_tests {
    use std::io::Cursor;

    use image::{ImageFormat, RgbaImage};

    use super::{dimensions, thumb_size, thumbnail, THUMB_SIDE};

    fn png(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = Vec::new();
        RgbaImage::new(width, height)
            .write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png)
            .unwrap();
        bytes
    }

    #[test]
    fn a_large_image_shrinks_to_the_side_keeping_its_shape() {
        assert_eq!(thumb_size(1600, 800), (THUMB_SIDE, THUMB_SIDE / 2));
        assert_eq!(thumb_size(800, 1600), (THUMB_SIDE / 2, THUMB_SIDE));
        assert_eq!(thumb_size(8192, 1), (THUMB_SIDE, 1));
    }

    #[test]
    fn a_small_image_is_not_enlarged() {
        assert_eq!(thumb_size(100, 50), (100, 50));
        assert_eq!(thumb_size(THUMB_SIDE, THUMB_SIDE), (THUMB_SIDE, THUMB_SIDE));
    }

    #[test]
    fn the_thumbnail_is_a_small_jpeg_of_the_image() {
        let thumb = thumbnail(&png(1200, 600)).unwrap();
        assert!(thumb.starts_with(&[0xFF, 0xD8, 0xFF]), "a JPEG");
        assert_eq!(dimensions(&thumb).unwrap(), (THUMB_SIDE, THUMB_SIDE / 2));
    }

    #[test]
    fn a_picture_that_is_not_an_image_has_no_thumbnail() {
        assert!(thumbnail(b"not an image").is_err());
    }
}
