import { PHOTO_FIELDS, formatShotDate, type PhotoData } from "./photo-data";

// The Frame Plan: every rule for the Frame and the Text Blocks, as a pure function with no pixels.
// The canvas renderer only draws what the plan says. See GLOSSARY.md for the terms.

// The values of each setting with a fixed list. The types come from these lists, so a check against a list never misses a value.
export const LAYOUTS = ["classic", "postcard", "instant", "gallery", "spine"] as const;
export const FRAME_SIDES = ["top", "right", "bottom", "left"] as const;
export const ALIGNS = ["start", "center", "end"] as const;
export const WEIGHTS = ["regular", "bold"] as const;
export const ROTATIONS = [0, 90, 180, 270] as const;

/** The Layout of the whole Batch. */
export type Layout = (typeof LAYOUTS)[number];

/** One side of the Frame. */
export type Side = (typeof FRAME_SIDES)[number];

/** The size of each Frame side, as a fraction of the output width. */
export type FrameSides = Record<Side, number>;

/** The largest size of a Frame side that the user can set. */
export const MAX_FRAME_SIDE = 0.4;

/** One piece of text on one Frame side. Sizes and distances are fractions of the output width. */
export interface TextBlock {
  id: string;
  side: Side;
  /** From the outer edge of the Frame side to the nearest edge of the text, so it stays on the Frame when the Photo is taller or shorter. */
  inset: number;
  /** Space kept free at both ends of the side, along it. */
  margin: number;
  /** Where the user dropped the text along its side: from the start of the side (left, or top), a fraction of the output width. Wins over `align`. */
  along?: number;
  /** Where the text sits along its side: start (left or top), center, or end (right or bottom). */
  align: (typeof ALIGNS)[number];
  /** One line. `**bold**` makes bold runs; Fields such as {Model} or {ShotDate:dd} show the data of each Photo. */
  text: string;
  /** The key of a Font in app/fonts.ts. */
  font: string;
  size: number;
  /** "auto" is dark or light text, whichever reads better on the Frame colour; else "#rrggbb". */
  color: string;
  weight: (typeof WEIGHTS)[number];
  /** Clockwise turn of the text: 90° reads top to bottom, 270° bottom to top. */
  rotation: Rotation;
}

/** Where a block sits on a Frame side. Text Blocks and the Palette use the same place. */
export type BlockPlace = Pick<TextBlock, "side" | "inset" | "margin" | "along" | "align">;

/** The Palette: a row of squares on a Frame side, placed like a Text Block. */
export interface PaletteItem extends BlockPlace {
  /** The width of one square, a fraction of the output width. It shrinks to fit the Frame side. */
  size: number;
}

/** The id of the Palette for dropping and moving, like the id of a Text Block. */
export const PALETTE_ID = "palette";

/** Shared settings. Every size is a fraction of the output width. */
export interface FrameSettings {
  layout: Layout;
  aspectRatio: string; // "W:H", or ORIGINAL for the Aspect Ratio of the Photo itself
  frameColor: string; // "#rrggbb"
  frame: FrameSides;
  textBlocks: TextBlock[];
  palette: PaletteItem | null;
}

/** The width the px values below were designed at. */
export const BASE_WIDTH = 1080;
/** A px size at BASE_WIDTH as a fraction of the output width, so it scales with the Download Width. */
export const atBase = (px: number) => px / BASE_WIDTH;
/** The px size at BASE_WIDTH of a fraction of the output width. */
export const pxAtBase = (fraction: number) => Math.round(fraction * BASE_WIDTH);

/** The Aspect Ratio value for Original: the Aspect Ratio of the Photo itself, with no crop. */
export const ORIGINAL = "original";

/** Text sizes in px at a 1080 px wide Framed Photo, for the size dropdowns. */
export const TEXT_SIZES = [12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40];

const block = (b: Partial<TextBlock> & Pick<TextBlock, "id" | "side" | "inset" | "text" | "size">): TextBlock => ({
  margin: 0,
  align: "center",
  font: "sans",
  color: "auto",
  weight: "regular",
  rotation: 0,
  ...b,
});

/** The Frame sides, the Text Blocks and the Palette that picking a Layout sets. The user can change them after. */
export function layoutPreset(layout: Layout): Pick<FrameSettings, "layout" | "frame" | "textBlocks" | "palette"> {
  if (layout === "postcard") {
    return {
      layout,
      // A Frame of 26 px around the Photo, and on the right a column of 40% of the Photo width and a Frame.
      frame: { top: atBase(26), right: atBase(338), bottom: atBase(26), left: atBase(26) },
      textBlocks: [
        block({ id: "location", side: "right", inset: atBase(26), size: atBase(40), text: "{Location}", weight: "bold", rotation: 90, align: "start" }),
        block({ id: "shotDate", side: "right", inset: atBase(82), size: atBase(18), text: "{ShotDate}", rotation: 90, align: "start" }),
      ],
      // Bottom right of the right column: squares of a fifth of the column, 26 px from the right edge.
      palette: { side: "right", inset: atBase(26), margin: 0, align: "end", size: atBase(57.3) },
    };
  }
  if (layout === "instant") {
    // Like an instant-film print: a thin Frame and a tall bottom side. The text lines up with the Photo edges.
    const edge = { margin: atBase(40) };
    return {
      layout,
      frame: { top: atBase(40), right: atBase(40), bottom: atBase(200), left: atBase(40) },
      textBlocks: [
        block({ id: "model", side: "bottom", inset: atBase(88), size: atBase(24), text: "{Model}", align: "start", ...edge }),
        block({ id: "shotDate", side: "bottom", inset: atBase(60), size: atBase(18), text: "{ShotDate}", align: "start", ...edge }),
        // The text is the user's own signature; a Text Edit changes it per Photo.
        block({ id: "signature", side: "bottom", inset: atBase(60), size: atBase(64), text: "Signature", font: "script", align: "end", ...edge }),
      ],
      palette: null,
    };
  }
  if (layout === "gallery") {
    // A thin Frame and a taller bottom side, with small text that lines up with the Photo edges.
    const edge = { margin: atBase(30) };
    return {
      layout,
      frame: { top: atBase(30), right: atBase(30), bottom: atBase(130), left: atBase(30) },
      textBlocks: [
        block({ id: "location", side: "bottom", inset: atBase(66), size: atBase(20), text: "{Location}", weight: "bold", align: "start", ...edge }),
        block({ id: "shotDate", side: "bottom", inset: atBase(40), size: atBase(16), text: "{ShotDate:yyyy年M月}", align: "start", ...edge }),
        block({ id: "number", side: "bottom", inset: atBase(40), size: atBase(16), text: "#{ShotDate:dd}-{ShutterCount:3}", align: "end", ...edge }),
      ],
      palette: null,
    };
  }
  if (layout === "spine") {
    // A wide left side. 270 degrees reads from bottom to top, so the text starts at the bottom (align "end") and the second line sits nearer the Photo.
    const spine = { rotation: 270 as const, align: "end" as const, margin: atBase(26) };
    return {
      layout,
      frame: { top: atBase(26), right: atBase(26), bottom: atBase(26), left: atBase(150) },
      textBlocks: [
        block({ id: "camera", side: "left", inset: atBase(40), size: atBase(28), text: "Shot on **{Model}** {Make}", ...spine }),
        block({ id: "exposure", side: "left", inset: atBase(84), size: atBase(18), text: "{Focal}  {Aperture}  {Shutter}  {ISO}", ...spine }),
      ],
      palette: null,
    };
  }
  return {
    layout,
    frame: { top: atBase(26), right: atBase(26), bottom: atBase(108), left: atBase(26) },
    textBlocks: [
      block({ id: "camera", side: "bottom", inset: atBase(48), size: atBase(26), text: "Shot on **{Make} {Model}**" }),
      block({ id: "exposure", side: "bottom", inset: atBase(23), size: atBase(16), text: "{Focal}  {Aperture}  {Shutter}  {ISO}" }),
    ],
    palette: null,
  };
}

/** The Text Blocks with one more: a small line at the bottom, with an id no other Text Block has. */
export function addTextBlock(blocks: readonly TextBlock[]): TextBlock[] {
  let n = blocks.length + 1;
  while (blocks.some((b) => b.id === `text-${n}`)) n++;
  const added: TextBlock = {
    id: `text-${n}`,
    side: "bottom",
    inset: atBase(8),
    margin: 0,
    align: "center",
    text: "New text",
    font: "sans",
    size: atBase(16),
    color: "auto",
    weight: "regular",
    rotation: 0,
  };
  return [...blocks, added];
}

/** A Palette at the bottom right of the bottom Frame side, small enough for any Layout. */
export const addPalette = (): PaletteItem => ({ side: "bottom", inset: atBase(8), margin: atBase(26), align: "end", size: atBase(24) });

/** True when the user changed the Frame sides, the Text Blocks or the Palette since the Layout was picked. */
export function arrangementChanged(settings: FrameSettings): boolean {
  const { frame, textBlocks, palette } = settings;
  const preset = layoutPreset(settings.layout);
  return JSON.stringify({ frame, textBlocks, palette }) !== JSON.stringify({ frame: preset.frame, textBlocks: preset.textBlocks, palette: preset.palette });
}

export const DEFAULT_SETTINGS: FrameSettings = {
  aspectRatio: "1:1",
  frameColor: "#ffffff",
  ...layoutPreset("classic"),
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A run of text with one weight. */
export interface TextRun {
  text: string;
  bold: boolean;
}

/** A Text Block placed on the Framed Photo, in output pixels. */
export interface PlacedTextBlock {
  id: string;
  runs: TextRun[];
  font: string;
  size: number; // px, after any shrink to fit
  color: string;
  rotation: Rotation;
  /** The box of the text after the rotation. It is inside the Frame side, so never on the Photo. */
  box: Rect;
  /** Where the baseline starts. Draw by turning the canvas by `rotation` about this point, then drawing the runs from 0,0. */
  origin: { x: number; y: number };
  /** The width of the text along its own direction, px. */
  length: number;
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
  textBlocks: PlacedTextBlock[];
  /** The place of the Palette, or null when it is not shown (no Palette in the settings, no colours, or no room). */
  palette: { box: Rect } | null;
  /** The Palette squares, from left to right; empty when `palette` is null. */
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
export type Rotation = (typeof ROTATIONS)[number];

export interface PlanInput {
  photo: { width: number; height: number }; // upright from the EXIF orientation, before the Rotation
  rotation?: Rotation;
  /** The data of the Photo that the Fields fill in from (see photo-data.ts). */
  data: Pick<PhotoData, "fields" | "shotDate" | "shutterCount">;
  settings: FrameSettings;
  outputWidth: OutputWidth;
  /** The text of {Location}: the place the GPS data gives, or "". */
  location?: string;
  /** The Palette colours of the cropped Photo, the largest group first (see palette.ts). */
  palette?: readonly string[];
  /** The width of a run of text in px. The worker passes the canvas measure; with none, the plan estimates. */
  measure?: MeasureText;
}

const DARK_TEXT = "#1f2937";
const LIGHT_TEXT = "#f4f4f5";

/** WCAG relative luminance of a "#rrggbb" colour, from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The text colour with the higher WCAG contrast on the Frame colour. */
function autoColor(frameColor: string) {
  const frame = luminance(frameColor);
  return contrast(frame, luminance(LIGHT_TEXT)) > contrast(frame, luminance(DARK_TEXT)) ? LIGHT_TEXT : DARK_TEXT;
}

/** True for "#rrggbb". */
export const isHexColor = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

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
    // Start just above the answer (the 0.1 floor keeps Frame sides of 90% of the width or more finite), then step down past rounding.
    const { left, right } = settings.frame;
    width = Math.ceil(target / Math.max(0.1, 1 - left - right)) + 2;
    while (width > 1 && photoWidthAt(width, settings.frame) > target) width--;
  }

  let plan = layout(input, width);
  const area = plan.width * plan.height;
  if (area <= MAX_CANVAS_PIXELS) return { ...plan, reduced: false };
  // The height grows about in step with the width, so scale both by the square root, then step down past rounding.
  width = Math.floor(width * Math.sqrt(MAX_CANVAS_PIXELS / area));
  while ((plan = layout(input, width)).width * plan.height > MAX_CANVAS_PIXELS && width > 1) width--;
  return { ...plan, reduced: true };
}

/** The px size of each Frame side at a given output width. */
function sidesAt(width: number, frame: FrameSides): Record<Side, number> {
  const px = (fraction: number) => Math.max(0, Math.round(fraction * width));
  // Keep at least 1 px of Photo, whatever the fractions.
  const across = (fraction: number) => Math.min(px(fraction), Math.floor((width - 1) / 2));
  return { top: px(frame.top), bottom: px(frame.bottom), left: across(frame.left), right: across(frame.right) };
}

/** The Photo area width in px at a given output width. */
function photoWidthAt(width: number, frame: FrameSides) {
  const { left, right } = sidesAt(width, frame);
  return width - left - right;
}

// A line of text of size s is round(1.2 s) px high (2 px at least, so a 1 px side shows no text); its baseline is round(0.9 s) px below the top, so the rest is room for descenders.
const lineHeight = (size: number) => Math.max(2, Math.round(size * 1.2));
const ascent = (size: number) => Math.round(size * 0.9);

/** Width of one run of text in px. */
export type MeasureText = (run: TextRun, font: string, size: number) => number;
// shortcut: with no real measure (tests, the first plan in the worker) the text is about 0.55 of its size per character; the worker passes the canvas measure.
const estimateText: MeasureText = (run, _font, size) => run.text.length * size * 0.55;

/** The names that a Field can have. */
export const FIELD_NAMES = [...PHOTO_FIELDS, "ShotDate", "Location", "ShutterCount"] as const;

/** True when one of the texts has the {Location} Field, so the city list must load. */
export const usesLocation = (texts: readonly string[]) => texts.some((t) => t.includes("{Location}"));

/** The value of a Field ("" with no data), or undefined for a name or format that no Field has. */
function fieldValue(name: string, format: string | undefined, { data, location = "" }: Pick<PlanInput, "data" | "location">) {
  if (name === "ShotDate") return formatShotDate(data.shotDate, format);
  if (name === "ShutterCount") {
    // The format is the number of last digits to show, with leading zeros: 12345 gives "345" and 46 gives "046".
    if (format !== undefined && !/^[1-9]\d*$/.test(format)) return undefined;
    const count = data.shutterCount === null ? "" : String(data.shutterCount);
    return format === undefined ? count : count && count.slice(-Number(format)).padStart(Number(format), "0");
  }
  if (format !== undefined) return undefined;
  if (name === "Location") return location;
  return (PHOTO_FIELDS as readonly string[]).includes(name) ? (data.fields[name as keyof PhotoData["fields"]] ?? "") : undefined;
}

/** The text of a Text Block with its Fields filled, or null when it has Fields and none has data. */
function fillFields(text: string, input: Pick<PlanInput, "data" | "location">): string | null {
  let fields = 0;
  let filled = 0;
  let missingCount = false;
  // A Field with no data goes with the spaces before it.
  const out = text.replace(/(\s*)\{(\w+)(?::([^{}]*))?\}/g, (match, before: string, name: string, format?: string) => {
    const value = fieldValue(name, format, input)?.trim();
    if (value === undefined) return match; // an unknown name shows as typed
    fields++;
    if (!value) {
      // A Text Block with a Shutter Count Field needs a Shutter Count, so "#15-" never shows as "#-".
      if (name === "ShutterCount") missingCount = true;
      return "";
    }
    filled++;
    return before + value;
  });
  return missingCount || (fields > 0 && filled === 0) ? null : out.trim();
}

/** "a **b** c" as runs: the parts between ** are bold. */
const parseRuns = (text: string, bold: boolean): TextRun[] =>
  text
    .split("**")
    // A bold part starts at its first letter: a Make with no data leaves its space behind.
    .map((part, i) => ({ text: i % 2 === 1 ? part.trimStart() : part, bold: bold || i % 2 === 1 }))
    .filter((run) => run.text);

function layout(input: PlanInput, outputWidth: number): Omit<FramePlan, "reduced"> {
  const { photo, rotation = 0, settings } = input;
  const width = outputWidth;
  const sides = sidesAt(width, settings.frame);

  const original = settings.aspectRatio === ORIGINAL;
  const turned = rotation % 180 !== 0;
  const ratio = photoAreaRatio(photo, rotation, settings.aspectRatio);
  const photoWidth = photoWidthAt(width, settings.frame);
  const photoHeight = Math.max(1, Math.round(photoWidth / ratio));
  const photoRect = { x: sides.left, y: sides.top, width: photoWidth, height: photoHeight };
  const height = sides.top + photoHeight + sides.bottom;

  // A value the canvas cannot read would leave the Frame black under dark text, so use white.
  const frameColor = isHexColor(settings.frameColor) ? settings.frameColor : DEFAULT_SETTINGS.frameColor;

  // The strip of each Frame side. The left and right strips run between the top and bottom strips.
  const strips: Record<Side, Rect> = {
    top: { x: 0, y: 0, width, height: sides.top },
    bottom: { x: 0, y: height - sides.bottom, width, height: sides.bottom },
    left: { x: 0, y: sides.top, width: sides.left, height: photoHeight },
    right: { x: width - sides.right, y: sides.top, width: sides.right, height: photoHeight },
  };

  const swatches = settings.palette ? paletteSwatches(input, width, strips[settings.palette.side], settings.palette) : [];

  const textBlocks: PlacedTextBlock[] = [];
  for (const b of settings.textBlocks) {
    const placed = placeTextBlock(b, strips[b.side], { width, measure: input.measure ?? estimateText }, input, frameColor);
    if (placed) textBlocks.push(placed);
  }

  return {
    width,
    height,
    palette: swatches.length ? { box: swatchBox(swatches) } : null,
    swatches,
    textBlocks,
    frameColor,
    // A quarter turn swaps the Photo's sides. A centred crop stays centred, so only the ratio flips.
    // Original takes the whole Photo, so the rounding of the Photo area cannot crop a pixel.
    source: original
      ? { x: 0, y: 0, width: photo.width, height: photo.height }
      : centredCrop(photo, turned ? photoHeight / photoWidth : photoWidth / photoHeight),
    rotation,
    photo: photoRect,
  };
}

/** One Text Block inside its strip of the Frame, or null when it does not show or does not fit at any size. */
function placeTextBlock(
  b: TextBlock,
  strip: Rect,
  { width, measure }: { width: number; measure: MeasureText },
  input: Pick<PlanInput, "data" | "location">,
  frameColor: string,
): PlacedTextBlock | null {
  const text = fillFields(b.text, input);
  const runs = text === null ? [] : parseRuns(text, b.weight === "bold");
  if (!runs.some((r) => r.text.trim())) return null;

  const horizontal = b.side === "top" || b.side === "bottom";
  const space = spaceOf(b, strip, width);
  if (!space) return null;
  const { free, room } = space;

  // Shrink until the box fits the side, across and along.
  let size = Math.max(1, Math.round(b.size * width));
  let length: number;
  let lineH: number;
  let box: { width: number; height: number };
  for (;;) {
    lineH = lineHeight(size);
    length = Math.ceil(runs.reduce((sum, r) => sum + measure(r, b.font, size), 0));
    box = b.rotation % 180 ? { width: lineH, height: length } : { width: length, height: lineH };
    const [across, along] = horizontal ? [box.height, box.width] : [box.width, box.height];
    if (across <= free && along <= room) break;
    if (size <= 1) return null;
    size = Math.max(1, Math.min(size - 1, Math.floor(size * Math.min(free / across, room / along))));
  }

  const rect = placeBox(b, strip, width, box);

  // The baseline starts at the corner of the box that the text starts from after the turn.
  const up = ascent(size);
  const down = lineH - up;
  const origin = {
    0: { x: rect.x, y: rect.y + up },
    90: { x: rect.x + down, y: rect.y },
    180: { x: rect.x + length, y: rect.y + down },
    270: { x: rect.x + up, y: rect.y + length },
  }[b.rotation];

  return {
    id: b.id,
    runs,
    font: b.font,
    size,
    color: b.color !== "auto" && isHexColor(b.color) ? b.color : autoColor(frameColor),
    rotation: b.rotation,
    box: rect,
    origin,
    length,
  };
}

/** The room of a block on its Frame side in px: across the side, and along it between the margins. Null with no room. */
function spaceOf(b: BlockPlace, strip: Rect, width: number) {
  const px = (fraction: number) => Math.max(0, Math.round(fraction * width));
  const horizontal = b.side === "top" || b.side === "bottom";
  const thickness = horizontal ? strip.height : strip.width;
  const room = (horizontal ? strip.width : strip.height) - 2 * px(b.margin);
  if (thickness < 1 || room < 1) return null;
  return { free: thickness - Math.min(px(b.inset), thickness - 1), room };
}

/** The box of a block on its Frame side. Across the side: from the outer edge. Along the side: where it was dropped, else by the alignment. */
function placeBox(b: BlockPlace, strip: Rect, width: number, box: { width: number; height: number }): Rect {
  const px = (fraction: number) => Math.max(0, Math.round(fraction * width));
  const horizontal = b.side === "top" || b.side === "bottom";
  const [thickness, length] = horizontal ? [strip.height, strip.width] : [strip.width, strip.height];
  const [boxAcross, boxAlong] = horizontal ? [box.height, box.width] : [box.width, box.height];
  const inset = Math.min(px(b.inset), thickness - 1);
  const margin = px(b.margin);
  const room = length - 2 * margin;
  const start = horizontal ? strip.x : strip.y;
  const along0 = start + margin;
  // `along` counts from the start of the side, as dropTextBlock gives it, and the margin only limits it.
  const alongPos =
    b.along !== undefined
      ? start + Math.max(margin, Math.min(px(b.along), margin + room - boxAlong))
      : along0 + (b.align === "start" ? 0 : b.align === "center" ? Math.round((room - boxAlong) / 2) : room - boxAlong);
  const acrossPos = {
    top: strip.y + inset,
    bottom: strip.y + strip.height - inset - boxAcross,
    left: strip.x + inset,
    right: strip.x + strip.width - inset - boxAcross,
  }[b.side];
  return horizontal ? { x: alongPos, y: acrossPos, ...box } : { x: acrossPos, y: alongPos, ...box };
}

/** The box around the Palette squares. */
function swatchBox(swatches: Swatch[]): Rect {
  const last = swatches[swatches.length - 1];
  return { x: swatches[0].x, y: swatches[0].y, width: last.x + last.size - swatches[0].x, height: swatches[0].size };
}

/** The Palette: up to 3 squares in a row, placed like a Text Block, and shrunk until the row fits its Frame side. */
function paletteSwatches({ palette = [] }: PlanInput, width: number, strip: Rect, item: PaletteItem): Swatch[] {
  const colors = palette.slice(0, 3);
  const space = spaceOf(item, strip, width);
  if (!colors.length || !space) return [];
  // The row is across the squares wide and one square high; on the left and right sides "across" is its width.
  const horizontal = item.side === "top" || item.side === "bottom";
  const rowOf = (size: number) => ({ size, gap: Math.round(size * 0.25), width: colors.length * size + (colors.length - 1) * Math.round(size * 0.25) });
  let row = rowOf(Math.max(1, Math.round(item.size * width)));
  while (row.size > 1) {
    const [across, along] = horizontal ? [row.size, row.width] : [row.width, row.size];
    if (across <= space.free && along <= space.room) break;
    row = rowOf(row.size - 1);
  }
  const box = placeBox(item, strip, width, { width: row.width, height: row.size });
  return colors.map((color, i) => ({ x: box.x + i * (row.size + row.gap), y: box.y, size: row.size, color }));
}

/**
 * Where a Text Block, or the Palette (PALETTE_ID), goes when the user drops it with the middle of its box at `point` (output px).
 * The side is the Frame side under the point; a point on the Photo takes the nearest side, and a corner takes top or bottom.
 * The box stays on the Frame, so it never lands on the Photo. `inset` and `along` are fractions of the output width.
 */
export function dropTextBlock(
  plan: FramePlan,
  id: string,
  point: { x: number; y: number },
): { side: Side; inset: number; along: number } {
  const { photo, width, height } = plan;
  const { box } = (id === PALETTE_ID ? plan.palette : plan.textBlocks.find((b) => b.id === id))!;
  const thickness: Record<Side, number> = {
    top: photo.y,
    bottom: height - photo.y - photo.height,
    left: photo.x,
    right: width - photo.x - photo.width,
  };
  // The distance of the point past each edge of the Photo toward its side; the most positive is the side under the point.
  const past: Record<Side, number> = {
    top: photo.y - point.y,
    bottom: point.y - (photo.y + photo.height),
    left: photo.x - point.x,
    right: point.x - (photo.x + photo.width),
  };
  // Order top, bottom, left, right: a corner (past two sides) takes the first, and a tie on the Photo takes the first too.
  const sides = (["top", "bottom", "left", "right"] as const).filter((s) => thickness[s] > 0);
  const side = sides.reduce((best, s) => (past[s] > past[best] ? s : best), sides[0] ?? "bottom");

  const horizontal = side === "top" || side === "bottom";
  const [across, along] = horizontal ? [box.height, box.width] : [box.width, box.height];
  const [centreAcross, centreAlong] = horizontal ? [point.y, point.x] : [point.x, point.y];
  const total = horizontal ? height : width;
  const edge = side === "top" || side === "left" ? centreAcross - across / 2 : total - (centreAcross + across / 2);
  const inset = Math.max(0, Math.min(edge, thickness[side] - across));
  const start = horizontal ? 0 : photo.y;
  const length = horizontal ? width : photo.height;
  const pos = Math.max(0, Math.min(centreAlong - along / 2 - start, length - along));
  return { side, inset: inset / width, along: pos / width };
}
