import type { PostcardText } from "./location";

// The Frame Plan: every rule for the Frame and the Caption, as a pure function with no pixels.
// The canvas renderer only draws what the plan says. See GLOSSARY.md for the terms.

export const CAPTION_TAGS = [
  "Make",
  "Model",
  "FocalLength",
  "FNumber",
  "ExposureTime",
  "ISOSpeedRatings",
] as const;
export type CaptionTag = (typeof CAPTION_TAGS)[number];

/** EXIF descriptions (as ExifReader gives them) of the Caption tags the Photo has. */
export type Exif = Partial<Record<CaptionTag, string>>;

/** The Layout of the whole Batch. */
export type Layout = "classic" | "postcard";

/** Shared settings. Every size is a fraction of the output width. */
export interface FrameSettings {
  layout: Layout;
  aspectRatio: string; // "W:H", or ORIGINAL for the Aspect Ratio of the Photo itself
  frameColor: string; // "#rrggbb"
  visibleTags: readonly CaptionTag[];
  frameWidth: number; // width of the Frame at the top, left and right
  bottomPadding: number; // space below the last Caption line
  cameraFontSize: number;
  exposureFontSize: number;
  textGap: number; // from the Photo to the first Caption line
  lineGap: number; // from the Camera Line to the Exposure Line
  locationFontSize: number; // Postcard only
  shotDateFontSize: number; // Postcard only
}

/** The Aspect Ratio value for Original: the Aspect Ratio of the Photo itself, with no crop. */
export const ORIGINAL = "original";

/** The width the px values below were designed at. */
export const BASE_WIDTH = 1080;
/** A px size at BASE_WIDTH as a fraction of the output width, so it scales with the Download Width. */
export const atBase = (px: number) => px / BASE_WIDTH;
/** The px size at BASE_WIDTH of a fraction of the output width. */
export const pxAtBase = (fraction: number) => Math.round(fraction * BASE_WIDTH);

/** Text sizes in px at a 1080 px wide Framed Photo, for the size dropdowns. */
export const TEXT_SIZES = [12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40];

export const DEFAULT_SETTINGS: FrameSettings = {
  layout: "classic",
  aspectRatio: "1:1",
  frameColor: "#ffffff",
  visibleTags: CAPTION_TAGS,
  frameWidth: atBase(26),
  bottomPadding: atBase(28),
  cameraFontSize: atBase(26),
  exposureFontSize: atBase(16),
  textGap: atBase(52),
  lineGap: atBase(28),
  locationFontSize: atBase(40),
  shotDateFontSize: atBase(18),
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CaptionLine {
  /** Plain text drawn before `text`. "Shot on " for the Camera Line. */
  prefix: string;
  /** Bold for the Camera Line, regular for the Exposure Line. */
  text: string;
  bold: boolean;
  fontSize: number; // px
  y: number; // baseline, px; lines are centred on the output width
  color: string;
}

/** A Postcard line, turned 90° clockwise: it reads top to bottom from (x, y). */
export interface VerticalLine {
  text: string;
  bold: boolean;
  fontSize: number; // px
  x: number; // the right edge of the line (the tops of its letters), px
  y: number; // where the text starts, px
  maxLength: number; // px down from y; longer text is squeezed to fit
  color: string;
}

/** One Palette square. */
export interface Swatch {
  x: number;
  y: number;
  size: number; // px, the width and the height
  color: string;
}

export interface FramePlan {
  width: number;
  height: number;
  frameColor: string;
  /** The part of the Photo to draw (centred crop), in Photo pixels before the Rotation. */
  source: Rect;
  /** Clockwise turn to apply to `source` when it is drawn into `photo`. */
  rotation: Rotation;
  /** Where the Photo goes on the Framed Photo, in output pixels. */
  photo: Rect;
  lines: CaptionLine[];
  /** The Postcard Location and Shot Date; empty for Classic. */
  verticalLines: VerticalLine[];
  /** The Postcard Palette, from left to right; empty for Classic. */
  swatches: Swatch[];
  /** True when the asked-for size passed MAX_CANVAS_PIXELS, so the plan is smaller than asked. */
  reduced: boolean;
}

/** The width of the Framed Photo in px, or FULL for the width of the cropped Photo. */
export const FULL = "full";
export type OutputWidth = number | typeof FULL;

/** The largest canvas area iOS Safari draws (about 16.7 million px, any shape). A bigger canvas fails with no error. */
// shortcut: every browser gets the iOS limit; desktop browsers allow more, so detect the limit per browser if users want bigger Full downloads.
export const MAX_CANVAS_PIXELS = 4096 * 4096;

/** Clockwise Rotation in degrees, on top of the EXIF orientation. */
export type Rotation = 0 | 90 | 180 | 270;

/** The user's Caption text for one Photo. A missing line comes from the EXIF data; an empty string leaves the line out. */
export interface CaptionEdits {
  camera?: string; // the camera name after "Shot on"
  exposure?: string; // the whole Exposure Line
}

export interface PlanInput {
  photo: { width: number; height: number }; // upright from the EXIF orientation, before the Rotation
  rotation?: Rotation;
  exif: Exif;
  captionEdits?: CaptionEdits;
  settings: FrameSettings;
  outputWidth: OutputWidth;
  /** The Location and Shot Date text for a Postcard, as typed or as the EXIF data gives it. */
  postcardText?: PostcardText;
  /** The Palette colours of the cropped Photo, the largest group first (see palette.ts). */
  palette?: readonly string[];
}

function formatTag(tag: CaptionTag, value: string): string {
  if (tag === "ExposureTime") return `${value}s`;
  if (tag === "ISOSpeedRatings") return `ISO${value}`;
  return value;
}

const DARK_CAPTION = { camera: "#1f2937", exposure: "#3f3f46" };
const LIGHT_CAPTION = { camera: "#f4f4f5", exposure: "#d4d4d8" };

/** WCAG relative luminance of a "#rrggbb" colour, from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The Caption colours with the higher WCAG contrast on the Frame colour. */
// Both lines change together, so the Camera Line colour decides; the Exposure Line differs from it on only a few greys.
function captionColors(frameColor: string) {
  const frame = luminance(frameColor);
  const dark = contrast(frame, luminance(DARK_CAPTION.camera));
  const light = contrast(frame, luminance(LIGHT_CAPTION.camera));
  return light > dark ? LIGHT_CAPTION : DARK_CAPTION;
}

/** The Camera Line (without "Shot on") and Exposure Line text. Edited text wins over the tag selection. */
export function captionText(exif: Exif, visible: readonly CaptionTag[], edits: CaptionEdits = {}) {
  const shown = CAPTION_TAGS.filter((t) => visible.includes(t) && exif[t]);
  const camera = shown
    .filter((t) => t === "Make" || t === "Model")
    .map((t) => exif[t])
    .join(" ");
  const exposure = shown
    .filter((t) => t !== "Make" && t !== "Model")
    .map((t) => formatTag(t, exif[t]!))
    .join("  ");
  // Blank edited text leaves its line out, "Shot on" included.
  return { camera: edits.camera?.trim() ?? camera, exposure: edits.exposure?.trim() ?? exposure };
}

/** Custom Aspect Ratios must stay in this range. Past it, the canvas gets too tall to render or the Photo area thins to a line. */
export const MIN_RATIO = 1 / 10;
export const MAX_RATIO = 10;

/** The width/height of a "W:H" value, or null when the value is not two positive numbers in the allowed range. */
export function parseRatio(ratio: string): number | null {
  const parts = ratio.split(":").map(Number);
  if (parts.length !== 2) return null;
  const [w, h] = parts;
  if (!(w > 0 && h > 0 && Number.isFinite(w) && Number.isFinite(h))) return null;
  return w / h >= MIN_RATIO && w / h <= MAX_RATIO ? w / h : null;
}

/** The largest centred part of `photo` with the given width/height ratio. */
function centredCrop(photo: { width: number; height: number }, ratio: number): Rect {
  if (photo.width / photo.height > ratio) {
    const width = photo.height * ratio;
    return { x: (photo.width - width) / 2, y: 0, width, height: photo.height };
  }
  const height = photo.width / ratio;
  return { x: 0, y: (photo.height - height) / 2, width: photo.width, height };
}

/** The Photo as it shows after the Rotation. */
function turnedSize(photo: { width: number; height: number }, rotation: Rotation) {
  return rotation % 180 ? { width: photo.height, height: photo.width } : photo;
}

/** The width/height of the Photo area. */
function photoAreaRatio(photo: { width: number; height: number }, rotation: Rotation, aspectRatio: string) {
  const turned = turnedSize(photo, rotation);
  return aspectRatio === ORIGINAL ? turned.width / turned.height : (parseRatio(aspectRatio) ?? 1);
}

export function planFrame(input: PlanInput): FramePlan {
  const { photo, rotation = 0, settings, outputWidth } = input;
  let width = outputWidth;
  if (width === FULL) {
    // As wide as the cropped Photo after the Rotation, so the Photo keeps its own pixels.
    const turned = turnedSize(photo, rotation);
    const target = Math.round(Math.min(turned.width, turned.height * photoAreaRatio(photo, rotation, settings.aspectRatio)));
    // Start just above the answer (the 0.1 floor keeps a Frame of half the width or more finite), then step down past rounding.
    const [frames, photoShare] = settings.layout === "postcard" ? [3, 1 / (1 + POSTCARD_COLUMN)] : [2, 1];
    width = Math.ceil(target / photoShare / Math.max(0.1, 1 - frames * settings.frameWidth)) + 2;
    while (width > 1 && photoWidthAt(width, settings) > target) width--;
  }

  let plan = layout(input, width);
  const area = plan.width * plan.height;
  if (area <= MAX_CANVAS_PIXELS) return { ...plan, reduced: false };
  // The height grows about in step with the width, so scale both by the square root, then step down past rounding.
  width = Math.floor(width * Math.sqrt(MAX_CANVAS_PIXELS / area));
  while ((plan = layout(input, width)).width * plan.height > MAX_CANVAS_PIXELS && width > 1) width--;
  return { ...plan, reduced: true };
}

/** The Postcard text column width, as a part of the Photo width. */
const POSTCARD_COLUMN = 0.4;

/** The Photo area width in px at a given output width. */
function photoWidthAt(width: number, settings: FrameSettings) {
  const frameWidth = frameWidthAt(width, settings.frameWidth);
  // Postcard: Frame, Photo, Frame, text column, Frame; the column is 40% of the Photo width.
  if (settings.layout === "postcard") return Math.max(1, Math.round((width - 3 * frameWidth) / (1 + POSTCARD_COLUMN)));
  return width - frameWidth * 2;
}

/** The Frame width in px at a given output width. */
function frameWidthAt(width: number, fraction: number) {
  // Keep at least 1 px of Photo, whatever the fraction.
  return Math.min(Math.max(0, Math.round(fraction * width)), Math.floor((width - 1) / 2));
}

function layout(input: PlanInput, outputWidth: number): Omit<FramePlan, "reduced"> {
  const { photo, rotation = 0, exif, captionEdits, settings } = input;
  const px = (fraction: number) => Math.max(0, Math.round(fraction * outputWidth));
  const width = outputWidth;
  const frameWidth = frameWidthAt(width, settings.frameWidth);

  const original = settings.aspectRatio === ORIGINAL;
  const turned = rotation % 180 !== 0;
  const ratio = photoAreaRatio(photo, rotation, settings.aspectRatio);
  const photoWidth = photoWidthAt(width, settings);
  const photoHeight = Math.max(1, Math.round(photoWidth / ratio));
  const photoRect = { x: frameWidth, y: frameWidth, width: photoWidth, height: photoHeight };

  const postcard = settings.layout === "postcard";
  const text = captionText(exif, settings.visibleTags, captionEdits);
  // A value the canvas cannot read would leave the Frame black under dark text, so use white.
  const frameColor = /^#[0-9a-f]{6}$/i.test(settings.frameColor) ? settings.frameColor : DEFAULT_SETTINGS.frameColor;
  const colors = captionColors(frameColor);
  const wanted = [
    { prefix: "Shot on ", text: text.camera, bold: true, size: settings.cameraFontSize, color: colors.camera },
    { prefix: "", text: text.exposure, bold: false, size: settings.exposureFontSize, color: colors.exposure },
  ].filter((l) => l.text && !postcard); // Postcard has no Caption

  let y = frameWidth + photoHeight;
  const lines: CaptionLine[] = wanted.map((l, i) => {
    const fontSize = Math.max(1, px(l.size));
    // A gap smaller than the font would let the text overlap the line above it.
    y += Math.max(px(i === 0 ? settings.textGap : settings.lineGap), fontSize);
    return { prefix: l.prefix, text: l.text, bold: l.bold, fontSize, y, color: l.color };
  });

  const last = lines.at(-1);
  // Room below the last baseline for descenders such as "g" and "y".
  const height = last
    ? y + Math.max(px(settings.bottomPadding), Math.ceil(last.fontSize * 0.3))
    : frameWidth + photoHeight + frameWidth;

  return {
    width,
    height,
    ...(postcard
      ? postcardColumn(input, { width, frameWidth, photoRect, colors, px })
      : { verticalLines: [], swatches: [] }),
    frameColor,
    // A quarter turn swaps the Photo's sides. A centred crop stays centred, so only the ratio flips.
    // Original takes the whole Photo, so the rounding of the Photo area cannot crop a pixel.
    source: original
      ? { x: 0, y: 0, width: photo.width, height: photo.height }
      : centredCrop(photo, turned ? photoHeight / photoWidth : photoWidth / photoHeight),
    rotation,
    photo: photoRect,
    lines,
  };
}

/** The Postcard text and Palette, in the column right of the Photo. */
function postcardColumn(
  { postcardText, palette = [], settings }: PlanInput,
  { width, frameWidth, photoRect, colors, px }: {
    width: number;
    frameWidth: number;
    photoRect: Rect;
    colors: { camera: string; exposure: string };
    px: (fraction: number) => number;
  },
): Pick<FramePlan, "verticalLines" | "swatches"> {
  const right = width - frameWidth;
  const column = right - (photoRect.x + photoRect.width + frameWidth);
  const photoBottom = photoRect.y + photoRect.height;

  // A row of squares at the bottom right, its bottom in line with the Photo bottom.
  const size = Math.max(1, Math.round(column * 0.2));
  const gap = Math.round(size * 0.25);
  const swatches = palette.slice(0, 3).map((color, i, all) => ({
    x: right - (all.length - i) * size - (all.length - 1 - i) * gap,
    y: photoBottom - size,
    size,
    color,
  }));

  // From the top of the Photo down to a gap above the Palette.
  const end = swatches.length ? photoBottom - size - Math.round(size / 2) : photoBottom;
  const wanted = [
    { text: postcardText?.location ?? "", bold: true, size: settings.locationFontSize, color: colors.camera },
    { text: postcardText?.shotDate ?? "", bold: false, size: settings.shotDateFontSize, color: colors.exposure },
  ].filter((l) => l.text.trim());

  // The first line sits at the outer edge; each next line sits to its left.
  let x = right;
  const verticalLines = wanted.map((l) => {
    const fontSize = Math.max(1, px(l.size));
    const line = { text: l.text, bold: l.bold, fontSize, x, y: photoRect.y, maxLength: Math.max(1, end - photoRect.y), color: l.color };
    x -= fontSize + Math.round(fontSize * 0.4);
    return line;
  });
  return { verticalLines, swatches };
}
