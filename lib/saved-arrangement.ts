import { MAX_FRAME_SIDE, type FrameSettings } from "./frame-plan";

// The last arrangement, saved in the browser. It holds no Photo data, no EXIF data and no Text Edits.

/** The settings that make up the arrangement. The Aspect Ratio and the Download Width are not part of it. */
export type Arrangement = Pick<FrameSettings, "layout" | "frame" | "frameColor" | "textBlocks" | "palette">;

const KEY = "photo-framer:arrangement";
/** Raise this when the shape or the meaning of an Arrangement changes: older saved arrangements are then discarded. */
const VERSION = 1;

/** Opens the browser storage. A function, because reading `window.localStorage` itself throws when storage is blocked. */
type OpenStorage = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Saves the arrangement in place of the last one. With blocked or full storage, it saves nothing. */
export function saveArrangement(open: OpenStorage, { layout, frame, frameColor, textBlocks, palette }: Arrangement): void {
  const arrangement: Arrangement = { layout, frame, frameColor, textBlocks, palette };
  try {
    open().setItem(KEY, JSON.stringify({ version: VERSION, arrangement }));
  } catch {
    // The app works without a saved arrangement.
  }
}

/** The saved arrangement, or null when there is none, or it is from another version, or the app cannot read it. `fonts` are the Font keys. */
export function loadArrangement(open: OpenStorage, fonts: readonly string[]): Arrangement | null {
  try {
    const saved: unknown = JSON.parse(open().getItem(KEY) ?? "null");
    if (!isRecord(saved) || saved.version !== VERSION || !isArrangement(saved.arrangement, fonts)) return null;
    const { layout, frame, frameColor, textBlocks, palette } = saved.arrangement;
    return { layout, frame, frameColor, textBlocks, palette };
  } catch {
    return null;
  }
}

/** Removes the saved arrangement, so the next visit starts with Classic. */
export function clearArrangement(open: OpenStorage): void {
  try {
    open().removeItem(KEY);
  } catch {
    // Blocked storage holds no saved arrangement.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isOneOf = (value: unknown, options: readonly unknown[]) => options.includes(value);
const isColor = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
/** A distance as a fraction of the output width. */
const isFraction = (value: unknown, max = 1): value is number => typeof value === "number" && value >= 0 && value <= max;
const isSize = (value: unknown) => isFraction(value) && value > 0;

const SIDES = ["top", "right", "bottom", "left"];

const isPlace = (p: Record<string, unknown>) =>
  isOneOf(p.side, SIDES) &&
  isFraction(p.inset) &&
  isFraction(p.margin) &&
  isOneOf(p.align, ["start", "center", "end"]) &&
  // Along a tall Photo, this can be more than one output width.
  (p.along === undefined || isFraction(p.along, Number.MAX_VALUE));

const isTextBlock = (b: unknown, fonts: readonly string[]) =>
  isRecord(b) &&
  isPlace(b) &&
  typeof b.id === "string" &&
  typeof b.text === "string" &&
  isOneOf(b.font, fonts) &&
  isSize(b.size) &&
  (b.color === "auto" || isColor(b.color)) &&
  isOneOf(b.weight, ["regular", "bold"]) &&
  isOneOf(b.rotation, [0, 90, 180, 270]);

function isArrangement(a: unknown, fonts: readonly string[]): a is Arrangement {
  if (!isRecord(a)) return false;
  const { layout, frame, frameColor, textBlocks, palette } = a;
  return (
    isOneOf(layout, ["classic", "postcard", "instant", "gallery", "spine"]) &&
    isRecord(frame) &&
    SIDES.every((side) => isFraction(frame[side], MAX_FRAME_SIDE)) &&
    isColor(frameColor) &&
    Array.isArray(textBlocks) &&
    textBlocks.every((b) => isTextBlock(b, fonts)) &&
    new Set(textBlocks.map((b) => b.id)).size === textBlocks.length &&
    (palette === null || (isRecord(palette) && isPlace(palette) && isSize(palette.size)))
  );
}
