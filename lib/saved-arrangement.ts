import { ALIGNS, FRAME_SIDES, LAYOUTS, MAX_FRAME_SIDE, ROTATIONS, WEIGHTS, isHexColor, type FrameSettings } from "./frame-plan";

// The last Arrangement, saved in the browser. It holds no Photo data, no EXIF data and no Text Edits.

const ARRANGEMENT_FIELDS = ["layout", "frame", "frameColor", "textBlocks", "palette"] as const;
/** The settings that make up the Arrangement. The Aspect Ratio and the Download Width are not part of it. */
export type Arrangement = Pick<FrameSettings, (typeof ARRANGEMENT_FIELDS)[number]>;

const KEY = "photo-framer:arrangement";
/** Raise this when the shape or the meaning of an Arrangement changes: older saved Arrangements are then discarded. */
const VERSION = 1;

/** Opens the browser storage. A function, because reading `window.localStorage` itself throws when storage is blocked. */
type OpenStorage = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Saves the Arrangement in place of the last one. With blocked or full storage, it saves nothing. */
export function saveArrangement(open: OpenStorage, { layout, frame, frameColor, textBlocks, palette }: Arrangement): void {
  const arrangement: Arrangement = { layout, frame, frameColor, textBlocks, palette };
  try {
    open().setItem(KEY, JSON.stringify({ version: VERSION, arrangement }));
  } catch {
    // The app works without a saved Arrangement.
  }
}

/** The saved Arrangement, or null when there is none, or it is from another version, or the app cannot read it. `fonts` are the Font keys. */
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

/** Removes the saved Arrangement, so the next visit starts with Classic. */
export function clearArrangement(open: OpenStorage): void {
  try {
    open().removeItem(KEY);
  } catch {
    // Blocked storage holds no saved Arrangement.
  }
}

/**
 * Saves the Arrangement when one of its own settings changes, and not for the other settings.
 * `last` starts as the defaults, which are not saved until the user changes them.
 */
export function arrangementSaver(open: OpenStorage, last: Arrangement) {
  return {
    /** Call it after every settings change; a second call with the same Arrangement does nothing. */
    save(settings: Arrangement) {
      if (ARRANGEMENT_FIELDS.every((field) => settings[field] === last[field])) return;
      last = settings;
      saveArrangement(open, settings);
    },
    /** Clears the saved Arrangement. `settings` are the ones after the reset, not saved until the next change. */
    reset(settings: Arrangement) {
      last = settings;
      clearArrangement(open);
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isOneOf = (value: unknown, options: readonly unknown[]) => options.includes(value);
/** A distance as a fraction of the output width. */
const isFraction = (value: unknown, max = 1): value is number => typeof value === "number" && value >= 0 && value <= max;
const isSize = (value: unknown) => isFraction(value) && value > 0;

const isPlace = (p: Record<string, unknown>) =>
  isOneOf(p.side, FRAME_SIDES) &&
  isFraction(p.inset) &&
  isFraction(p.margin) &&
  isOneOf(p.align, ALIGNS) &&
  // Along a tall Photo, this can be more than one output width.
  (p.along === undefined || isFraction(p.along, Number.MAX_VALUE));

const isTextBlock = (b: unknown, fonts: readonly string[]) =>
  isRecord(b) &&
  isPlace(b) &&
  typeof b.id === "string" &&
  typeof b.text === "string" &&
  isOneOf(b.font, fonts) &&
  isSize(b.size) &&
  (b.color === "auto" || isHexColor(b.color)) &&
  isOneOf(b.weight, WEIGHTS) &&
  isOneOf(b.rotation, ROTATIONS);

function isArrangement(a: unknown, fonts: readonly string[]): a is Arrangement {
  if (!isRecord(a)) return false;
  const { layout, frame, frameColor, textBlocks, palette } = a;
  return (
    isOneOf(layout, LAYOUTS) &&
    isRecord(frame) &&
    FRAME_SIDES.every((side) => isFraction(frame[side], MAX_FRAME_SIDE)) &&
    isHexColor(frameColor) &&
    Array.isArray(textBlocks) &&
    textBlocks.every((b) => isTextBlock(b, fonts)) &&
    new Set(textBlocks.map((b) => b.id)).size === textBlocks.length &&
    (palette === null || (isRecord(palette) && isPlace(palette) && isSize(palette.size)))
  );
}
