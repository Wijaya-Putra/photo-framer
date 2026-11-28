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

/** Shared settings. Every size is a fraction of the output width. */
export interface FrameSettings {
  aspectRatio: string; // "W:H", or ORIGINAL for the Aspect Ratio of the Photo itself
  visibleTags: readonly CaptionTag[];
  frameWidth: number; // width of the Frame at the top, left and right
  bottomPadding: number; // space below the last Caption line
  cameraFontSize: number;
  exposureFontSize: number;
  textGap: number; // from the Photo to the first Caption line
  lineGap: number; // from the Camera Line to the Exposure Line
}

/** The Aspect Ratio value for Original: the Aspect Ratio of the Photo itself, with no crop. */
export const ORIGINAL = "original";

/** The width the px values below were designed at. */
export const BASE_WIDTH = 1080;
const atBase = (px: number) => px / BASE_WIDTH;

export const DEFAULT_SETTINGS: FrameSettings = {
  aspectRatio: "1:1",
  visibleTags: CAPTION_TAGS,
  frameWidth: atBase(26),
  bottomPadding: atBase(28),
  cameraFontSize: atBase(26),
  exposureFontSize: atBase(16),
  textGap: atBase(52),
  lineGap: atBase(28),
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
}

/** Clockwise Rotation in degrees, on top of the EXIF orientation. */
export type Rotation = 0 | 90 | 180 | 270;

export interface PlanInput {
  photo: { width: number; height: number }; // upright from the EXIF orientation, before the Rotation
  rotation?: Rotation;
  exif: Exif;
  settings: FrameSettings;
  outputWidth: number;
}

function formatTag(tag: CaptionTag, value: string): string {
  if (tag === "ExposureTime") return `${value}s`;
  if (tag === "ISOSpeedRatings") return `ISO${value}`;
  return value;
}

function captionText(exif: Exif, visible: readonly CaptionTag[]) {
  const shown = CAPTION_TAGS.filter((t) => visible.includes(t) && exif[t]);
  const camera = shown
    .filter((t) => t === "Make" || t === "Model")
    .map((t) => exif[t])
    .join(" ");
  const exposure = shown
    .filter((t) => t !== "Make" && t !== "Model")
    .map((t) => formatTag(t, exif[t]!))
    .join("  ");
  return { camera, exposure };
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

export function planFrame({ photo, rotation = 0, exif, settings, outputWidth }: PlanInput): FramePlan {
  const px = (fraction: number) => Math.max(0, Math.round(fraction * outputWidth));
  const width = outputWidth;
  // Keep at least 1 px of Photo, whatever the frameWidth.
  const frameWidth = Math.min(px(settings.frameWidth), Math.floor((width - 1) / 2));

  const original = settings.aspectRatio === ORIGINAL;
  const turned = rotation % 180 !== 0;
  const ratio = original
    ? turned ? photo.height / photo.width : photo.width / photo.height
    : (parseRatio(settings.aspectRatio) ?? 1);
  const photoWidth = width - frameWidth * 2;
  const photoHeight = Math.max(1, Math.round(photoWidth / ratio));
  const photoRect = { x: frameWidth, y: frameWidth, width: photoWidth, height: photoHeight };

  const text = captionText(exif, settings.visibleTags);
  const wanted = [
    { prefix: "Shot on ", text: text.camera, bold: true, size: settings.cameraFontSize, color: "#1f2937" },
    { prefix: "", text: text.exposure, bold: false, size: settings.exposureFontSize, color: "#3f3f46" },
  ].filter((l) => l.text);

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
    frameColor: "#ffffff",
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
