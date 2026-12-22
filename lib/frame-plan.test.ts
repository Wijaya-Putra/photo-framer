import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  FULL,
  MAX_CANVAS_PIXELS,
  TEXT_SIZES,
  addPalette,
  arrangementChanged,
  atBase,
  dropTextBlock,
  layoutPreset,
  pxAtBase,
  parseRatio,
  planFrame,
  usesLocation,
  type FramePlan,
  type Layout,
  type FrameSettings,
  type OutputWidth,
  type PaletteItem,
  type PlacedTextBlock,
  type Rect,
  type Rotation,
  type TextBlock,
} from "./frame-plan";
import { blocksWithEdits } from "./batch";
import { NO_PHOTO_DATA, photoData as photoDataOf, type ExifTags, type PhotoData } from "./photo-data";

// Only the Shutter Count reads the file, see shutter-count.test.ts.
const photoData = (tags: ExifTags) => photoDataOf(tags, new Uint8Array());

// ExifReader tags of the README sample Photo.
const tag = (description: string) => ({ value: description, description });
const fujiTags: ExifTags = {
  Make: tag("FUJIFILM"),
  Model: tag("X-M5"),
  LensModel: tag("XF23mmF1.4 R"),
  FocalLength: tag("45 mm"),
  FNumber: tag("f/5.6"),
  ExposureTime: tag("1/4000"),
  ISOSpeedRatings: tag("1250"),
  DateTimeOriginal: tag("2024:07:20 14:03:00"),
};
const fuji = photoData(fujiTags);
const landscape = { width: 6000, height: 4000 };

const plan = (data: PhotoData, overrides: Partial<FrameSettings> = {}, outputWidth: OutputWidth = 1080) =>
  planFrame({
    photo: landscape,
    data,
    settings: { ...DEFAULT_SETTINGS, ...overrides },
    outputWidth,
  });

/** The text of each placed Text Block, with the runs joined. */
const texts = (p: FramePlan) => p.textBlocks.map((b) => b.runs.map((r) => r.text).join(""));

/** A Classic arrangement with one Text Block changed. */
const withBlock = (id: string, change: Partial<TextBlock>): Partial<FrameSettings> => ({
  textBlocks: DEFAULT_SETTINGS.textBlocks.map((b) => (b.id === id ? { ...b, ...change } : b)),
});

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("Text Blocks in Classic", () => {
  it("has a Camera Line and an Exposure Line from the EXIF data", () => {
    const p = plan(fuji);
    expect(p.textBlocks.map((b) => b.runs)).toEqual([
      [
        { text: "Shot on ", bold: false },
        { text: "FUJIFILM X-M5", bold: true },
      ],
      [{ text: "45mm  f/5.6  1/4000s  ISO1250", bold: false }],
    ]);
  });

  it("keeps the space before the camera name out of the bold text when the Photo has no Make", () => {
    const p = plan(photoData({ ...fujiTags, Make: undefined }));
    expect(p.textBlocks[0].runs).toEqual([
      { text: "Shot on ", bold: false },
      { text: "X-M5", bold: true },
    ]);
  });

  it("leaves out the whole Camera Line, with 'Shot on', when the Photo has no camera name", () => {
    const p = plan(photoData({ ...fujiTags, Make: undefined, Model: undefined }));
    expect(texts(p)).toEqual(["45mm  f/5.6  1/4000s  ISO1250"]);
  });

  it("leaves out the Exposure Line when the Photo has no exposure data", () => {
    expect(texts(plan(photoData({ Make: tag("FUJIFILM"), Model: tag("X-M5") })))).toEqual(["Shot on FUJIFILM X-M5"]);
  });

  it("still frames a Photo with no EXIF data at all, with no text and the same Frame", () => {
    const p = plan(NO_PHOTO_DATA);
    expect(p.textBlocks).toEqual([]);
    // The bottom side does not shrink to the text: the Frame stays as it is with text.
    expect(p.height).toBe(plan(fuji).height);
  });

  it("draws the Camera Line and the Exposure Line centred on the width", () => {
    for (const b of plan(fuji).textBlocks) {
      expect(Math.abs(b.box.x + b.box.width / 2 - 540)).toBeLessThanOrEqual(0.5);
    }
  });
});

describe("Geometry", () => {
  it("matches the old server output at the UI defaults", () => {
    // Old sharp route with padding 26, 1:1: 1080 x (26 + 1028 + 52 + 28 + 28).
    const p = plan(fuji);
    expect([p.width, p.height]).toEqual([1080, 1162]);
    expect(p.photo).toEqual({ x: 26, y: 26, width: 1028, height: 1028 });
    expect(p.textBlocks.map((b) => [b.origin.y, b.size])).toEqual([
      [1106, 26],
      [1134, 16],
    ]);
  });

  it("scales every size with the output width", () => {
    const p = plan(fuji, {}, 2160);
    expect([p.width, p.height]).toEqual([2160, 2324]);
    expect(p.textBlocks.map((b) => b.size)).toEqual([52, 32]);
  });

  it("crops a landscape Photo from the centre", () => {
    // 6000 x 4000 into 1:1 keeps the middle 4000 x 4000.
    expect(plan(fuji).source).toEqual({ x: 1000, y: 0, width: 4000, height: 4000 });
  });

  it("crops a portrait Photo from the centre", () => {
    const p = planFrame({
      photo: { width: 3000, height: 4000 },
      data: NO_PHOTO_DATA,
      settings: { ...DEFAULT_SETTINGS, aspectRatio: "3:2" },
      outputWidth: 1080,
    });
    // 3:2 of a 3000-wide Photo is about 3000 x 2000 (the Photo area is rounded to whole px), centred vertically.
    const { x, y, width, height } = p.source;
    expect([x, width]).toEqual([0, 3000]);
    expect(Math.abs(height - 2000)).toBeLessThan(2);
    expect(y * 2 + height).toBeCloseTo(4000);
    expect(p.photo.height).toBe(Math.round(1028 / 1.5));
  });

  it("keeps some Photo when the Frame is too wide", () => {
    const p = plan(fuji, { frame: { top: 0.6, right: 0.6, bottom: 0.6, left: 0.6 } });
    expect(p.photo.width).toBeGreaterThan(0);
    expect(p.photo.height).toBeGreaterThan(0);
  });

  it("gives each Frame side its own size", () => {
    const p = plan(NO_PHOTO_DATA, { frame: { top: atBase(10), right: atBase(20), bottom: atBase(30), left: atBase(40) } });
    expect(p.photo.x).toBe(40);
    expect(p.photo.y).toBe(10);
    expect(p.photo.width).toBe(1080 - 40 - 20);
    expect(p.height).toBe(10 + p.photo.height + 30);
  });
});

describe("Frame side presets", () => {
  const px = (layout: Layout) =>
    Object.values(layoutPreset(layout).frame).map(pxAtBase) as [number, number, number, number];

  it("sets the first side sizes of each Layout: top, right, bottom, left", () => {
    expect(px("classic")).toEqual([26, 26, 108, 26]);
    expect(px("postcard")).toEqual([26, 338, 26, 26]);
  });

  it("makes the Classic preset the default settings", () => {
    expect(DEFAULT_SETTINGS).toMatchObject(layoutPreset("classic"));
  });
});

describe("A Text Block never covers the Photo", () => {
  const sizes = { top: atBase(60), right: atBase(90), bottom: atBase(80), left: atBase(70) };
  const bigBlock = (id: string, side: TextBlock["side"], rotation: Rotation, size: number): TextBlock => ({
    id,
    side,
    inset: atBase(5),
    margin: atBase(5),
    align: "center",
    text: "A long line of text that cannot fit anywhere {Model}",
    font: "sans",
    size: atBase(size),
    color: "auto",
    weight: "bold",
    rotation,
  });
  const sides = ["top", "right", "bottom", "left"] as const;
  const rotations: Rotation[] = [0, 90, 180, 270];

  it("holds for every Aspect Ratio, Rotation and Download Width", () => {
    const blocks = sides.flatMap((side) =>
      rotations.map((r, i) => bigBlock(`${side}${r}`, side, r, 20 + i * 30)),
    );
    const settings = { ...DEFAULT_SETTINGS, frame: sizes, textBlocks: blocks };
    let seen = 0;
    for (const aspectRatio of ["1:1", "3:2", "9:16", "21:9", "original"]) {
      for (const rotation of rotations) {
        for (const outputWidth of [1080, 2160, FULL] as OutputWidth[]) {
          const p = planFrame({
            photo: { width: 3000, height: 2000 },
            rotation,
            data: fuji,
            settings: { ...settings, aspectRatio },
            outputWidth,
          });
          for (const b of p.textBlocks) {
            seen++;
            const where = `${aspectRatio} ${rotation} ${outputWidth} ${b.id}`;
            expect(overlaps(b.box, p.photo), where).toBe(false);
            expect(b.box.x, where).toBeGreaterThanOrEqual(0);
            expect(b.box.y, where).toBeGreaterThanOrEqual(0);
            expect(b.box.x + b.box.width, where).toBeLessThanOrEqual(p.width);
            expect(b.box.y + b.box.height, where).toBeLessThanOrEqual(p.height);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it("holds for a Text Block far from its side or past the end of it", () => {
    const far = { ...bigBlock("far", "bottom", 0, 20), inset: 5, margin: 5 };
    const p = plan(fuji, { frame: sizes, textBlocks: [far, { ...far, id: "past", inset: atBase(5), margin: 5 }] });
    for (const b of p.textBlocks) expect(overlaps(b.box, p.photo)).toBe(false);
  });

  it("keeps the Text Block on the Frame for Photos of different heights in one Batch", () => {
    for (const photo of [{ width: 6000, height: 4000 }, { width: 3000, height: 4000 }]) {
      const p = planFrame({ photo, data: fuji, settings: { ...DEFAULT_SETTINGS, aspectRatio: "original" }, outputWidth: 1080 });
      const [camera] = p.textBlocks;
      // The same distance from the bottom of the Framed Photo, so inside the bottom side.
      expect(p.height - (camera.box.y + camera.box.height)).toBe(48);
      expect(camera.box.y).toBeGreaterThanOrEqual(p.photo.y + p.photo.height);
    }
  });
});

describe("Text too big for its Frame side", () => {
  it("shrinks across the side until it fits", () => {
    // A 200 px Camera Line cannot fit in the 108 px bottom side.
    const p = plan(fuji, withBlock("camera", { size: atBase(200) }));
    const camera = p.textBlocks[0];
    expect(camera.size).toBeLessThan(200);
    expect(camera.box.y).toBeGreaterThanOrEqual(p.photo.y + p.photo.height);
    expect(camera.box.y + camera.box.height).toBeLessThanOrEqual(p.height);
    // The Frame does not grow for the text.
    expect(p.height).toBe(plan(fuji).height);
  });

  it("shrinks along the side when the text is longer than the side", () => {
    // 2.5 times the size per character: the Camera Line is longer than the 1080 px side at size 26.
    const measure = (run: { text: string }, _font: string, size: number) => run.text.length * size * 2.5;
    const p = planFrame({ photo: landscape, data: photoData({ ...fujiTags, FocalLength: undefined, ExposureTime: undefined, ISOSpeedRatings: undefined }), settings: DEFAULT_SETTINGS, outputWidth: 1080, measure });
    const [camera] = p.textBlocks;
    expect(camera.size).toBeLessThan(26);
    expect(camera.length).toBeLessThanOrEqual(1080);
    // Text that fits keeps its size.
    expect(p.textBlocks[1].size).toBe(16);
  });

  it("keeps the size when the text fits", () => {
    expect(plan(fuji).textBlocks.map((b) => b.size)).toEqual([26, 16]);
  });
});

describe("A Frame side at 0", () => {
  it("hides its Text Blocks, and shows them again when the side grows", () => {
    const frame = (bottom: number) => ({ ...DEFAULT_SETTINGS.frame, bottom });
    expect(plan(fuji, { frame: frame(0) }).textBlocks).toEqual([]);
    expect(plan(fuji, { frame: frame(atBase(108)) }).textBlocks).toHaveLength(2);
    // A side too thin for any text hides its Text Blocks too.
    expect(plan(fuji, { frame: frame(atBase(1)) }).textBlocks).toEqual([]);
  });

  it("hides only the Text Blocks of that side", () => {
    const p = plan(fuji, {
      frame: { ...DEFAULT_SETTINGS.frame, left: 0 },
      textBlocks: [...DEFAULT_SETTINGS.textBlocks, { ...DEFAULT_SETTINGS.textBlocks[0], id: "left", side: "left" }],
    });
    expect(p.textBlocks.map((b) => b.id)).toEqual(["camera", "exposure"]);
  });
});

describe("Fonts", () => {
  it("draws each Text Block in its own Font, so two Fonts can show on one Framed Photo", () => {
    const p = plan(fuji, withBlock("exposure", { font: "mono" }));
    expect(p.textBlocks.map((b) => b.font)).toEqual(["sans", "mono"]);
  });
});

describe("Text Block rotation", () => {
  const side = (rotation: Rotation) =>
    plan(fuji, {
      frame: { top: atBase(26), right: atBase(150), bottom: atBase(26), left: atBase(26) },
      textBlocks: [
        { ...DEFAULT_SETTINGS.textBlocks[0], id: "turned", text: "Hi", side: "right", rotation, align: "start", margin: 0, inset: atBase(20) },
      ],
    }).textBlocks[0] as PlacedTextBlock;

  it("turns the box: a quarter turn swaps its width and height", () => {
    const flat = side(0).box;
    for (const r of [90, 270] as const) {
      const turned = side(r).box;
      expect(turned.width).toBe(flat.height);
      expect(turned.height).toBe(flat.width);
    }
  });

  it("reads top to bottom at 90°: the text starts at the top of the box", () => {
    const b = side(90);
    expect(b.rotation).toBe(90);
    expect(b.origin.y).toBe(b.box.y);
    // The tops of the letters face the outer edge, which is the right edge of the box.
    expect(b.origin.x).toBeLessThan(b.box.x + b.box.width);
  });

  it("reads bottom to top at 270°: the text starts at the bottom of the box", () => {
    const b = side(270);
    expect(b.rotation).toBe(270);
    expect(b.origin.y).toBe(b.box.y + b.box.height);
    expect(b.origin.x).toBeGreaterThan(b.box.x);
  });

  it("starts at the right of the box at 180°, upside down", () => {
    const b = side(180);
    expect(b.origin.x).toBe(b.box.x + b.box.width);
  });
});

describe("Rotation", () => {
  const rotated = (rotation: Rotation, aspectRatio = "3:2") =>
    planFrame({
      photo: landscape,
      data: NO_PHOTO_DATA,
      settings: { ...DEFAULT_SETTINGS, aspectRatio },
      outputWidth: 1080,
      rotation,
    });

  it("keeps a landscape Photo whole at 0° and 180° with 3:2", () => {
    for (const r of [0, 180] as const) {
      // The Photo area is rounded to whole px, so the crop is within 2 px of the whole Photo.
      const { x, width, height } = rotated(r).source;
      expect([x, width]).toEqual([0, 6000]);
      expect(Math.abs(height - 4000)).toBeLessThan(3);
      expect(rotated(r).rotation).toBe(r);
    }
  });

  it("swaps width and height at 90° and 270°, then crops to the Aspect Ratio", () => {
    // Turned, the 6000 x 4000 Photo is 4000 x 6000; 3:2 of that is about 4000 wide x 2667 high.
    // In the unturned Photo's pixels that is about 2667 wide x 4000 high, centred.
    for (const r of [90, 270] as const) {
      const { x, y, width, height } = rotated(r).source;
      expect([y, height]).toEqual([0, 4000]);
      expect(Math.abs(width - 2667)).toBeLessThan(2);
      expect(x * 2 + width).toBeCloseTo(6000);
    }
  });

  it("does not change the Frame or the Photo area", () => {
    expect(rotated(90).photo).toEqual(rotated(0).photo);
  });
});

describe("Aspect Ratio", () => {
  const area = (aspectRatio: string, photo = landscape, rotation: Rotation = 0) =>
    planFrame({ photo, rotation, data: NO_PHOTO_DATA, settings: { ...DEFAULT_SETTINGS, aspectRatio }, outputWidth: 1080 });

  it("gives each preset the right Photo area", () => {
    // The Photo area is 1028 px wide at the defaults; heights are 1028 * H / W, rounded.
    const heights: Record<string, number> = {
      "1:1": 1028, "4:5": 1285, "9:16": 1828, "3:2": 685, "16:9": 578,
      "2:3": 1542, "3:4": 1371, "4:3": 771, "21:9": 441,
    };
    for (const [ratio, height] of Object.entries(heights)) {
      expect(area(ratio).photo, ratio).toEqual({ x: 26, y: 26, width: 1028, height });
    }
  });

  it("works with a custom W:H such as 5:7", () => {
    expect(area("5:7").photo.height).toBe(1439);
    // 5:7 of a 6000 x 4000 Photo keeps about 2857 x 4000 from the centre.
    const { x, y, width, height } = area("5:7").source;
    expect([y, height]).toEqual([0, 4000]);
    expect(Math.abs(width - 2857)).toBeLessThan(3);
    expect(x * 2 + width).toBeCloseTo(6000);
  });

  it("crops a portrait Photo from the centre with 5:7", () => {
    // 5:7 of a 3000 x 6000 Photo keeps about 3000 x 4200 from the centre.
    const { x, y, width, height } = area("5:7", { width: 3000, height: 6000 }).source;
    expect([x, width]).toEqual([0, 3000]);
    expect(Math.abs(height - 4200)).toBeLessThan(3);
    expect(y * 2 + height).toBeCloseTo(6000);
  });

  it("never crops with Original", () => {
    for (const photo of [landscape, { width: 3000, height: 4000 }, { width: 1234, height: 567 }]) {
      for (const r of [0, 90, 180, 270] as const) {
        expect(area("original", photo, r).source).toEqual({ x: 0, y: 0, ...photo });
      }
    }
  });

  it("gives Original the Photo's own shape, turned with the Rotation", () => {
    expect(area("original").photo.height).toBe(685); // 1028 * 4000 / 6000
    expect(area("original", landscape, 90).photo.height).toBe(1542); // 1028 * 6000 / 4000
  });
});

describe("parseRatio", () => {
  it("reads W:H as a width/height ratio", () => {
    expect(parseRatio("5:7")).toBeCloseTo(5 / 7);
    expect(parseRatio(" 1.5 : 1 ")).toBe(1.5);
    expect([parseRatio("1:10"), parseRatio("10:1")]).toEqual([0.1, 10]);
  });

  it("rejects an empty, zero or non-number value", () => {
    for (const bad of ["", ":", "0:1", "1:0", "a:b", "5", "5:", "-1:2", "1:2:3", "Infinity:1", "1:10000", "10000:1", "1:11"]) {
      expect(parseRatio(bad), bad).toBeNull();
    }
  });
});

describe("Download Width", () => {
  const sized = (outputWidth: OutputWidth, aspectRatio = "1:1", photo = landscape, rotation: Rotation = 0) =>
    planFrame({ photo, rotation, data: fuji, settings: { ...DEFAULT_SETTINGS, aspectRatio }, outputWidth });

  it("gives each width the right size, with the same look", () => {
    // 1080 x 1162 at the defaults; other widths keep that shape, as every size is a fraction of the width.
    for (const width of [1080, 2048, 3000]) {
      const p = sized(width);
      expect(p.width).toBe(width);
      expect(p.height / p.width).toBeCloseTo(1162 / 1080, 2);
      expect(p.reduced).toBe(false);
    }
  });

  it("makes Full as wide as the cropped Photo", () => {
    // 1:1 of 3000 x 2000 keeps 2000 px across; Original keeps all 3000.
    const small = { width: 3000, height: 2000 };
    expect(sized(FULL, "1:1", small).photo.width).toBe(2000);
    expect(sized(FULL, "original", small).photo.width).toBe(3000);
    // Turned, the Photo is 2000 x 3000; 3:2 of that is 2000 across.
    expect(sized(FULL, "3:2", small, 90).photo.width).toBe(2000);
    // An odd width that the Frame rounding could miss by 1 px.
    expect(sized(FULL, "original", { width: 3023, height: 2000 }).photo.width).toBe(3023);
    expect(sized(FULL, "original", small).reduced).toBe(false);
  });

  it("makes Full as wide as the cropped Photo with different left and right sides", () => {
    const settings = { ...DEFAULT_SETTINGS, frame: { top: 0.02, right: 0.3, bottom: 0.05, left: 0.07 } };
    const p = planFrame({ photo: { width: 3000, height: 2000 }, data: NO_PHOTO_DATA, settings, outputWidth: FULL });
    expect(p.photo.width).toBe(2000);
  });

  it("reduces a size over the canvas limit to fit, and flags it", () => {
    // A Full 48 MP Photo is about 8400 x 6400, so about 54 million px.
    const p = sized(FULL, "original", { width: 8064, height: 6048 });
    expect(p.reduced).toBe(true);
    expect(p.width * p.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(p.width * p.height).toBeGreaterThan(MAX_CANVAS_PIXELS * 0.98);
    // 4096 x about 4400 at 1:1 is over the limit too; at 3:2 it fits.
    expect(sized(4096).reduced).toBe(true);
    expect(sized(4096, "3:2")).toMatchObject({ width: 4096, reduced: false });
  });
});

describe("Frame colour", () => {
  const DARK = "#1f2937";
  const LIGHT = "#f4f4f5";
  const framed = (frameColor: string) => plan(fuji, { frameColor });
  const textColors = (frameColor: string) => framed(frameColor).textBlocks.map((b) => b.color);

  it("uses the chosen Frame colour", () => {
    expect(framed("#123456").frameColor).toBe("#123456");
    expect(plan(fuji).frameColor).toBe("#ffffff");
    // A value that is not #rrggbb falls back to the white Frame.
    expect(framed("red").frameColor).toBe("#ffffff");
    expect(textColors("red")).toEqual([DARK, DARK]);
  });

  it("gives dark text on a white Frame and light text on a black Frame", () => {
    expect(textColors("#ffffff")).toEqual([DARK, DARK]);
    expect(textColors("#000000")).toEqual([LIGHT, LIGHT]);
  });

  it("gives the more readable text on a mid-tone Frame", () => {
    // WCAG contrast: on #777777 light is 4.07:1 and dark 3.28:1; on #999999 dark is 5.15:1, light 2.59:1.
    expect(textColors("#777777")[0]).toBe(LIGHT);
    expect(textColors("#999999")[0]).toBe(DARK);
    // A saturated colour: pure yellow is bright, pure blue is dark.
    expect(textColors("#ffff00")[0]).toBe(DARK);
    expect(textColors("#0000ff")[0]).toBe(LIGHT);
  });

  it("uses a fixed colour of a Text Block whatever the Frame colour", () => {
    const p = plan(fuji, { frameColor: "#000000", ...withBlock("camera", { color: "#ff0000" }) });
    expect(p.textBlocks.map((b) => b.color)).toEqual(["#ff0000", LIGHT]);
  });
});

describe("Postcard", () => {
  const postcard = (
    location = "Tokyo, Japan",
    { colors = ["#ff0000", "#00ff00", "#0000ff"], outputWidth = 1080 as OutputWidth, photo = landscape, data = fuji } = {},
  ) =>
    planFrame({
      photo,
      data,
      location,
      palette: colors,
      settings: { ...DEFAULT_SETTINGS, ...layoutPreset("postcard") },
      outputWidth,
    });

  it("has a text column of about 40% of the Photo width on the right", () => {
    const p = postcard();
    const frame = p.photo.x;
    const column = p.width - p.photo.width - 3 * frame;
    expect(Math.abs(column - 0.4 * p.photo.width)).toBeLessThanOrEqual(1);
  });

  it("has the same Frame width on every side of the Photo", () => {
    const p = postcard();
    const frame = p.photo.x;
    expect(frame).toBe(26);
    expect(p.photo.y).toBe(frame);
    expect(p.height - (p.photo.y + p.photo.height)).toBe(frame);
    // The Location and the Palette end at the right Frame.
    expect(p.textBlocks[0].box.x + p.textBlocks[0].box.width).toBe(p.width - frame);
    const last = p.swatches.at(-1)!;
    expect(last.x + last.size).toBe(p.width - frame);
  });

  it("uses the Aspect Ratio for the Photo area", () => {
    const p = postcard();
    expect(p.photo.height).toBe(p.photo.width); // 1:1 at the defaults
  });

  it("puts the Palette bottom in line with the Photo bottom, the largest colour on the left", () => {
    const p = postcard();
    expect(p.swatches.map((s) => s.color)).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
    for (const s of p.swatches) expect(s.y + s.size).toBe(p.photo.y + p.photo.height);
    expect(p.swatches[0].x).toBeLessThan(p.swatches[1].x);
  });

  it("turns the text: the Location large and bold at the outer edge, the Shot Date small next to it", () => {
    const [location, shotDate] = postcard().textBlocks;
    expect([location.runs, location.size, location.rotation]).toEqual([[{ text: "Tokyo, Japan", bold: true }], 40, 90]);
    expect([shotDate.runs, shotDate.size, shotDate.rotation]).toEqual([
      [{ text: "Saturday, 20 July 2024", bold: false }],
      18,
      90,
    ]);
    // The Shot Date sits at the left of the Location, as before: 40 px of text and a 16 px gap.
    expect(shotDate.box.x + shotDate.box.width).toBe(location.box.x + location.box.width - 56);
    // Both read from the top of the Photo, and stop before the Palette.
    expect([location.box.y, shotDate.box.y]).toEqual([26, 26]);
    const p = postcard();
    expect(location.box.y + location.box.height).toBeLessThan(p.swatches[0].y);
  });

  it("leaves out an empty line", () => {
    const p = postcard(" ");
    expect(texts(p)).toEqual(["Saturday, 20 July 2024"]);
  });

  it("shows only the Photo and the Palette with no Location and no Shot Date", () => {
    const p = postcard("", { data: NO_PHOTO_DATA });
    expect(p.textBlocks).toEqual([]);
    expect(p.swatches).toHaveLength(3);
  });

  it("has no Camera Line, and Classic has no Palette", () => {
    expect(texts(postcard())).toEqual(["Tokyo, Japan", "Saturday, 20 July 2024"]);
    expect(plan(fuji).swatches).toEqual([]);
  });

  it("gives dark text on a white Frame and light text on a black Frame", () => {
    const colors = (frameColor: string) =>
      planFrame({
        photo: landscape,
        data: fuji,
        location: "Tokyo, Japan",
        settings: { ...DEFAULT_SETTINGS, ...layoutPreset("postcard"), frameColor },
        outputWidth: 1080,
      }).textBlocks.map((b) => b.color);
    expect(colors("#ffffff")).toEqual(["#1f2937", "#1f2937"]);
    expect(colors("#000000")).toEqual(["#f4f4f5", "#f4f4f5"]);
  });

  it("makes Full as wide as the cropped Photo", () => {
    const p = postcard(undefined, { outputWidth: FULL, photo: { width: 3000, height: 2000 } });
    expect(p.photo.width).toBe(2000);
    expect(p.reduced).toBe(false);
  });

  it("scales every size with the Download Width", () => {
    const p = postcard(undefined, { outputWidth: 2160 });
    expect(p.photo.x).toBe(52);
    expect(p.textBlocks.map((b) => b.size)).toEqual([80, 36]);
  });
});

describe("text size dropdown items", () => {
  it("each item maps to the fraction atBase(px) and back to the same px", () => {
    for (const px of TEXT_SIZES) {
      expect(atBase(px)).toBe(px / 1080);
      expect(pxAtBase(atBase(px))).toBe(px);
    }
  });

  it("the Classic Text Block defaults are dropdown items: 26 and 16", () => {
    expect(DEFAULT_SETTINGS.textBlocks.map((b) => pxAtBase(b.size))).toEqual([26, 16]);
    expect(TEXT_SIZES).toContain(26);
    expect(TEXT_SIZES).toContain(16);
  });
});

describe("Fields", () => {
  /** The text of the one Text Block in a Classic arrangement with the given text, or null when it does not show. */
  const field = (text: string, data = fuji, location?: string) => {
    const p = planFrame({
      photo: landscape,
      data,
      location,
      settings: { ...DEFAULT_SETTINGS, textBlocks: [{ ...DEFAULT_SETTINGS.textBlocks[0], text }] },
      outputWidth: 1080,
    });
    return p.textBlocks.length ? texts(p)[0] : null;
  };
  const pro = photoData({
    Make: tag("FUJIFILM"),
    Model: tag("X-Pro3"),
    LensModel: tag("XF23mmF1.4 R"),
    FocalLength: tag("23 mm"),
    FNumber: tag("f/2.8"),
    ExposureTime: tag("1/3800"),
    ISOSpeedRatings: tag("640"),
    DateTimeOriginal: tag("2024:07:20 14:03:00"),
  });

  it("fills in each Field with the formatted value", () => {
    expect(field("{Make}", pro)).toBe("FUJIFILM");
    expect(field("{Model}", pro)).toBe("X-Pro3");
    expect(field("{Lens}", pro)).toBe("XF23mmF1.4 R");
    expect(field("{Focal}", pro)).toBe("23mm");
    expect(field("{Aperture}", pro)).toBe("f/2.8");
    expect(field("{Shutter}", pro)).toBe("1/3800s");
    expect(field("{ISO}", pro)).toBe("ISO640");
    expect(field("{ShotDate}", pro)).toBe("Saturday, 20 July 2024");
    expect(field("{Location}", pro, "Tokyo, Japan")).toBe("Tokyo, Japan");
  });

  it("gives the Shot Date in the format after the colon", () => {
    expect(field("{ShotDate:MMMM yyyy}")).toBe("July 2024");
    expect(field("{ShotDate:yyyy年M月}")).toBe("2024年7月");
    expect(field("{ShotDate:yyyy.MM.dd}")).toBe("2024.07.20");
    expect(field("{ShotDate:dd}")).toBe("20");
    expect(field("#{ShotDate:dd}")).toBe("#20");
  });

  it("gives the Shutter Count, or its last digits with leading zeros", () => {
    const counted = { ...pro, shutterCount: 12345 };
    expect(field("{ShutterCount}", counted)).toBe("12345");
    expect(field("{ShutterCount:3}", counted)).toBe("345");
    expect(field("{ShutterCount:3}", { ...pro, shutterCount: 46 })).toBe("046");
    expect(field("#{ShutterCount:6}", counted)).toBe("#012345");
    expect(field("{ShutterCount:x}", counted)).toBe("{ShutterCount:x}");
  });

  it("leaves out a Text Block with a Shutter Count Field when the Photo has no Shutter Count", () => {
    expect(field("{ShutterCount}", pro)).toBeNull();
    expect(field("#{ShutterCount}-", pro)).toBeNull();
    expect(field("{Model} #{ShutterCount}", pro)).toBeNull();
    expect(field("{Model}", pro)).toBe("X-Pro3");
  });

  it("fills in the Fields among other text", () => {
    expect(field("Shot on {Make} {Model} at {Aperture}", pro)).toBe("Shot on FUJIFILM X-Pro3 at f/2.8");
  });

  it("leaves out a Field with no data, and the spaces next to it", () => {
    const noShutter = photoData({ ...fujiTags, ExposureTime: undefined });
    expect(field("{Focal}  {Aperture}  {Shutter}  {ISO}", noShutter)).toBe("45mm  f/5.6  ISO1250");
    expect(field("{Shutter}  {Focal}  {Aperture}", noShutter)).toBe("45mm  f/5.6");
    expect(field("{Focal}  {Aperture}  {Shutter}", noShutter)).toBe("45mm  f/5.6");
  });

  it("leaves out a Text Block with no data in any of its Fields", () => {
    expect(field("{Focal}  {Aperture}", NO_PHOTO_DATA)).toBeNull();
    expect(field("Shot on {Model}", NO_PHOTO_DATA)).toBeNull();
    expect(field("{Location}", fuji)).toBeNull();
    expect(field("{ShotDate}", NO_PHOTO_DATA)).toBeNull();
  });

  it("shows the Text Block when one of its Fields has data", () => {
    expect(field("{Model} {Lens}", photoData({ Model: tag("X-M5") }))).toBe("X-M5");
  });

  it("shows an unknown Field name as typed, so the user sees the mistake", () => {
    expect(field("{Modle}")).toBe("{Modle}");
    expect(field("{Model:x}")).toBe("{Model:x}");
    expect(field("{Modle} {Model}")).toBe("{Modle} X-M5");
    // A Text Block with only unknown names still shows, as typed.
    expect(field("{Modle}", NO_PHOTO_DATA)).toBe("{Modle}");
  });

  it("plans Classic from Fields", () => {
    expect(texts(plan(fuji))).toEqual(["Shot on FUJIFILM X-M5", "45mm  f/5.6  1/4000s  ISO1250"]);
  });
});

describe("dropping a Text Block", () => {
  // Classic at 1080 wide: Photo {26,26,1028,1028}, Frame sides 26 / 26 / 108 / 26, height 1162.
  const p = plan(fuji);
  const px = (fraction: number) => Math.round(fraction * p.width);
  const place = (point: { x: number; y: number }) => {
    const drop = dropTextBlock(p, "camera", point);
    return { side: drop.side, inset: px(drop.inset), along: px(drop.along) };
  };
  const box = p.textBlocks[0].box;

  it("keeps the Text Block on the side under the drop", () => {
    // 30 px below the Photo, on the bottom side, left of centre.
    const drop = place({ x: 300, y: 1100 });
    expect(drop.side).toBe("bottom");
    expect(drop.along).toBe(Math.round(300 - box.width / 2));
    expect(drop.inset).toBe(Math.round(1162 - 1100 - box.height / 2));
  });

  it("moves the Text Block to another side", () => {
    expect(place({ x: 10, y: 500 }).side).toBe("left");
    expect(place({ x: 1070, y: 500 }).side).toBe("right");
    expect(place({ x: 500, y: 5 }).side).toBe("top");
  });

  it("puts a drop on the Photo on the nearest side, at the edge of the Photo", () => {
    const nearBottom = place({ x: 500, y: 1000 });
    expect(nearBottom.side).toBe("bottom");
    expect(nearBottom.inset).toBe(1162 - 1054 - box.height); // the box touches the Photo edge
    const nearLeft = place({ x: 100, y: 500 });
    expect(nearLeft.side).toBe("left");
  });

  it("never puts the box on the Photo", () => {
    for (const point of [{ x: 540, y: 540 }, { x: 40, y: 600 }, { x: 1040, y: 1060 }, { x: 540, y: 1100 }]) {
      const d = dropTextBlock(p, "camera", point);
      const placed = plan(fuji, withBlock("camera", { side: d.side, inset: d.inset, along: d.along })).textBlocks.find((b) => b.id === "camera")!;
      expect(overlaps(placed.box, p.photo)).toBe(false);
    }
  });

  it("picks one side at a corner and keeps the Text Block on the Frame", () => {
    const corner = place({ x: 3, y: 3 });
    expect(["top", "left"]).toContain(corner.side);
    expect(place({ x: 3, y: 3 })).toEqual(corner);
    const far = place({ x: 1079, y: 1161 });
    expect(far.inset).toBeGreaterThanOrEqual(0);
    expect(far.along).toBeLessThanOrEqual(px(1) - box.width);
  });
});

describe("dropping a Text Block that has a margin", () => {
  // Instant, Spine and Gallery keep a margin at both ends of the side. The drop point is where the middle of the box lands.
  const cases = [
    { layout: "instant", id: "model" },
    { layout: "spine", id: "camera" },
    { layout: "gallery", id: "location" },
  ] as const;

  for (const { layout, id } of cases) {
    const settings = { ...DEFAULT_SETTINGS, ...layoutPreset(layout) };
    const planOf = (s: FrameSettings) => planFrame({ photo: landscape, data: fuji, settings: s, location: "Tokyo", outputWidth: 1080 });
    const moved = (dx: number, dy: number) => {
      const before = planOf(settings);
      const { box } = before.textBlocks.find((b) => b.id === id)!;
      const d = dropTextBlock(before, id, { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy });
      const textBlocks = settings.textBlocks.map((b) => (b.id === id ? { ...b, ...d } : b));
      return { before: box, after: planOf({ ...settings, textBlocks }).textBlocks.find((b) => b.id === id)!.box };
    };

    it(`${layout}: a drop where the box is leaves the box in place`, () => {
      const { before, after } = moved(0, 0);
      expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    });

    it(`${layout}: an arrow-key move of 2 px moves the box by 2 px`, () => {
      const { before, after } = moved(2, 2);
      // One of the two directions can be blocked by the end of the side or the edge of the Frame; the other must move by 2 px.
      const moves = [after.x - before.x, after.y - before.y];
      expect(moves.every((m) => m >= 0 && m <= 3)).toBe(true);
      expect(moves.some((m) => m >= 1)).toBe(true);
    });
  }
});

describe("Classic and Postcard at the default settings", () => {
  // The numbers come from the Frame Plan before the Text Blocks (master), for the sample Photo, 6000 x 4000.
  // The new plan can differ from them by 2 px, from the rounding of the Frame sides and of the text boxes.
  const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(2);
  const planOf = (layout: Layout, aspectRatio: string, outputWidth: OutputWidth) =>
    planFrame({
      photo: landscape,
      data: fuji,
      settings: { ...DEFAULT_SETTINGS, ...layoutPreset(layout), aspectRatio },
      location: "Tokyo, Japan",
      palette: ["#112233", "#445566", "#778899"],
      outputWidth,
    });

  const classic: [string, OutputWidth, number[], number[], number[]][] = [
    // Aspect Ratio, output width, [width, height, Photo width, Photo height], baselines, font sizes
    ["1:1", 1080, [1080, 1162, 1028, 1028], [1106, 1134], [26, 16]],
    ["4:5", 1080, [1080, 1419, 1028, 1285], [1363, 1391], [26, 16]],
    ["original", 1080, [1080, 819, 1028, 685], [763, 791], [26, 16]],
    ["1:1", 2160, [2160, 2324, 2056, 2056], [2212, 2268], [52, 32]],
    ["1:1", FULL, [3948, 4247, 3758, 3758], [4043, 4145], [95, 58]],
  ];
  it.each(classic)("Classic %s at %s keeps its size, Photo and baselines", (ratio, width, size, baselines, fontSizes) => {
    const p = planOf("classic", ratio, width);
    [p.width, p.height, p.photo.width, p.photo.height].forEach((v, i) => near(v, size[i]));
    p.textBlocks.forEach((b, i) => {
      near(b.origin.y, baselines[i]);
      near(b.size, fontSizes[i]);
    });
  });

  const postcard: [string, OutputWidth, number[], number[], number[], number[]][] = [
    // Aspect Ratio, output width, [width, height, Photo width, Photo height], right edge of the Location and the Shot Date, font sizes, first square [x, y, size]
    ["1:1", 1080, [1080, 768, 716, 716], [1054, 998], [40, 18], [855, 685, 57]],
    ["4:5", 1080, [1080, 947, 716, 895], [1054, 998], [40, 18], [855, 864, 57]],
    ["original", 1080, [1080, 529, 716, 477], [1054, 998], [40, 18], [855, 446, 57]],
    ["1:1", 2160, [2160, 1535, 1431, 1431], [2108, 1996], [80, 36], [1705, 1368, 115]],
    ["1:1", FULL, [4858, 3453, 3219, 3219], [4741, 4489], [180, 81], [3837, 3078, 258]],
  ];
  it.each(postcard)("Postcard %s at %s keeps its size, Photo, text and Palette", (ratio, width, size, edges, fontSizes, square) => {
    const p = planOf("postcard", ratio, width);
    [p.width, p.height, p.photo.width, p.photo.height].forEach((v, i) => near(v, size[i]));
    p.textBlocks.forEach((b, i) => {
      near(b.box.x + b.box.width, edges[i]);
      near(b.box.y, p.photo.y);
      near(b.size, fontSizes[i]);
    });
    [p.swatches[0].x, p.swatches[0].y, p.swatches[0].size].forEach((v, i) => near(v, square[i]));
    // The Palette ends at the bottom edge of the Photo.
    near(p.swatches[0].y + p.swatches[0].size, p.photo.y + p.photo.height);
  });
});

describe("usesLocation", () => {
  it("is true when a text has the {Location} Field", () => {
    expect(usesLocation(["Shot on {Model}", "Taken in {Location}"])).toBe(true);
  });

  it("is false with no {Location} Field, and for a name that only starts like it", () => {
    expect(usesLocation([])).toBe(false);
    expect(usesLocation(["{Model}", "Location", "{LocationX}"])).toBe(false);
  });
});

describe("Text Edits through planFrame", () => {
  const planWith = (edits: Record<string, string>, change: Partial<TextBlock> = {}) =>
    plan(fuji, { textBlocks: blocksWithEdits(withBlock("camera", change).textBlocks!, edits) });

  it("shows the Text Edit with its Fields and bold mark, in place of the Batch text", () => {
    const p = planWith({ camera: "Taken with **{Model}**" });
    expect(p.textBlocks[0].runs).toEqual([
      { text: "Taken with ", bold: false },
      { text: "X-M5", bold: true },
    ]);
  });

  it("leaves the Batch text of a Photo with no Text Edit", () => {
    expect(texts(planWith({}))[0]).toBe("Shot on FUJIFILM X-M5");
  });

  it("keeps the Text Edit when the Text Block moves or changes its style", () => {
    const p = planWith({ camera: "Mine" }, { align: "end", inset: atBase(30), size: atBase(20), weight: "bold" });
    expect(texts(p)[0]).toBe("Mine");
    expect(p.textBlocks[0].runs).toEqual([{ text: "Mine", bold: true }]);
  });

  it("hides the Text Block when the Text Edit is empty", () => {
    expect(texts(planWith({ camera: "" }))).toEqual(["45mm  f/5.6  1/4000s  ISO1250"]);
  });
});

describe("the Palette as a movable block", () => {
  const colors = ["#ff0000", "#00ff00", "#0000ff"];
  const plant = (palette: Partial<PaletteItem> | null, overrides: Partial<FrameSettings> = {}, outputWidth: OutputWidth = 1080) =>
    planFrame({
      photo: landscape,
      data: fuji,
      palette: colors,
      settings: { ...DEFAULT_SETTINGS, ...overrides, palette: palette && { ...addPalette(), ...palette } },
      outputWidth,
    });
  const strip = (p: FramePlan) => ({ x: 0, y: p.photo.y + p.photo.height, width: p.width, height: p.height - p.photo.y - p.photo.height });
  const box = (p: FramePlan) => p.palette!.box;

  it("adds to Classic on the bottom Frame side, off the Photo, with the colours in order", () => {
    const p = plant({});
    expect(p.swatches.map((s) => s.color)).toEqual(colors);
    expect(overlaps(box(p), p.photo)).toBe(false);
    expect(box(p).y).toBeGreaterThanOrEqual(strip(p).y);
    expect(box(p).y + box(p).height).toBeLessThanOrEqual(p.height);
    // The swatches fill the box, left to right.
    expect(p.swatches[0].x).toBe(box(p).x);
    expect(p.swatches[2].x + p.swatches[2].size).toBe(box(p).x + box(p).width);
  });

  it("has no Palette in the plan when the settings have none, or no colours came", () => {
    const p = plant(null);
    expect([p.palette, p.swatches]).toEqual([null, []]);
    const none = planFrame({ photo: landscape, data: fuji, settings: { ...DEFAULT_SETTINGS, palette: addPalette() }, outputWidth: 1080 });
    expect([none.palette, none.swatches]).toEqual([null, []]);
  });

  it("does not show on a Frame side with no room", () => {
    expect(plant({ side: "left" }, { frame: { ...DEFAULT_SETTINGS.frame, left: 0 } }).palette).toBeNull();
  });

  it("sits where the user drops it, by side and along the side", () => {
    const p = plant({ side: "left", inset: atBase(2), margin: 0, along: atBase(300) });
    expect(box(p).x + box(p).width).toBeLessThanOrEqual(p.photo.x);
    expect(box(p).y).toBe(p.photo.y + 300);
  });

  it("shrinks to fit its Frame side, across and along", () => {
    const p = plant({ size: 1 }); // 1080 px squares on a 108 px side
    const b = box(p);
    expect(b.height).toBeLessThanOrEqual(108);
    expect(b.width).toBeLessThanOrEqual(p.width);
    expect(overlaps(b, p.photo)).toBe(false);
    const left = plant({ side: "left", size: 1 });
    expect(box(left).x + box(left).width).toBeLessThanOrEqual(left.photo.x);
    expect(box(left).height).toBeLessThanOrEqual(left.photo.height);
  });

  it("keeps Postcard at its defaults: three squares at the bottom right of the right column", () => {
    const p = planFrame({
      photo: landscape,
      data: fuji,
      palette: colors,
      settings: { ...DEFAULT_SETTINGS, ...layoutPreset("postcard") },
      outputWidth: 1080,
    });
    expect(p.swatches).toEqual([
      { x: 855, y: 685, size: 57, color: "#ff0000" },
      { x: 926, y: 685, size: 57, color: "#00ff00" },
      { x: 997, y: 685, size: 57, color: "#0000ff" },
    ]);
  });

  it("never puts a dragged Palette on the Photo", () => {
    const p = plant({});
    for (const point of [{ x: 540, y: 540 }, { x: 40, y: 600 }, { x: 1040, y: 20 }, { x: 540, y: 1100 }]) {
      const d = dropTextBlock(p, "palette", point);
      expect(overlaps(box(plant(d)), p.photo)).toBe(false);
    }
  });

  it("drops the Palette like a Text Block: the middle of its box at the point", () => {
    const p = plant({});
    const d = dropTextBlock(p, "palette", { x: 300, y: 1100 });
    expect(d.side).toBe("bottom");
    expect(Math.round(d.along * 1080)).toBe(Math.round(300 - box(p).width / 2));
  });
});

describe("Instant", () => {
  const instant = (data = fuji) => planFrame({ photo: landscape, data, settings: { ...DEFAULT_SETTINGS, ...layoutPreset("instant") }, outputWidth: 1080 });
  const block = (p: FramePlan, id: string) => p.textBlocks.find((b) => b.id === id)!;

  it("has a bottom Frame side much taller than the other three", () => {
    const p = instant();
    const bottom = p.height - p.photo.y - p.photo.height;
    expect(bottom).toBeGreaterThanOrEqual(4 * p.photo.x);
    expect(p.photo.y).toBe(p.photo.x);
  });

  it("puts the Model above the Shot Date at the bottom left, in the sans Font", () => {
    const p = instant();
    expect(texts(p)).toEqual(["X-M5", "Saturday, 20 July 2024", "Signature"]);
    expect(block(p, "model").box.x).toBe(p.photo.x);
    expect(block(p, "shotDate").box.x).toBe(p.photo.x);
    expect(block(p, "model").box.y).toBeLessThan(block(p, "shotDate").box.y);
    expect(block(p, "model").font).toBe("sans");
  });

  it("puts a big signature in the script Font at the bottom right", () => {
    const p = instant();
    const sign = block(p, "signature");
    expect(sign.font).toBe("script");
    expect(sign.size).toBeGreaterThan(2 * block(p, "model").size);
    expect(sign.box.x + sign.box.width).toBe(p.photo.x + p.photo.width);
    expect(sign.box.y).toBeGreaterThanOrEqual(p.photo.y + p.photo.height);
  });

  it("has no Palette and no Text Block on the Photo", () => {
    const p = instant();
    expect(p.swatches).toEqual([]);
    for (const b of p.textBlocks) expect(overlaps(b.box, p.photo)).toBe(false);
  });
});

describe("Spine", () => {
  const spine = (data = fuji) => planFrame({ photo: landscape, data, settings: { ...DEFAULT_SETTINGS, ...layoutPreset("spine") }, outputWidth: 1080 });

  it("has a left Frame side much wider than the other three", () => {
    const p = spine();
    expect(p.photo.x).toBeGreaterThanOrEqual(4 * p.photo.y);
    expect(p.width - p.photo.x - p.photo.width).toBe(p.photo.y);
  });

  it("reads from bottom to top, the exposure line under the camera line", () => {
    const p = spine();
    expect(texts(p)).toEqual(["Shot on X-M5 FUJIFILM", "45mm  f/5.6  1/4000s  ISO1250"]);
    expect(p.textBlocks.map((b) => b.rotation)).toEqual([270, 270]);
    expect(p.textBlocks[0].runs.filter((r) => r.bold).map((r) => r.text)).toEqual(["X-M5"]);
    // Turned to read upward, "under" is toward the Photo, the right.
    expect(p.textBlocks[1].box.x).toBeGreaterThan(p.textBlocks[0].box.x);
    // The text starts at the bottom of the side, one Frame width above the Photo bottom.
    expect(p.textBlocks[0].box.y + p.textBlocks[0].box.height).toBe(p.photo.y + p.photo.height - 26);
  });

  it("keeps every Text Block on the left Frame side", () => {
    const p = spine();
    for (const b of p.textBlocks) {
      expect(b.box.x + b.box.width).toBeLessThanOrEqual(p.photo.x);
      expect(overlaps(b.box, p.photo)).toBe(false);
    }
  });
});

describe("Gallery", () => {
  const counted = { ...fuji, shutterCount: 46 };
  const gallery = (data: PhotoData = counted) => planFrame({ photo: landscape, data, location: "Tokyo, Japan", settings: { ...DEFAULT_SETTINGS, ...layoutPreset("gallery") }, outputWidth: 1080 });
  const block = (p: FramePlan, id: string) => p.textBlocks.find((b) => b.id === id)!;

  it("has a thin Frame and a taller bottom side", () => {
    const p = gallery();
    const bottom = p.height - p.photo.y - p.photo.height;
    expect(bottom).toBeGreaterThanOrEqual(3 * p.photo.x);
    expect(p.photo.y).toBe(p.photo.x);
  });

  it("puts the bold Location above the Shot Date at the bottom left, and the number at the bottom right", () => {
    const p = gallery();
    expect(texts(p)).toEqual(["Tokyo, Japan", "2024年7月", "#20-046"]);
    expect(block(p, "location").runs.every((r) => r.bold)).toBe(true);
    expect(block(p, "location").box.x).toBe(p.photo.x);
    expect(block(p, "shotDate").box.x).toBe(p.photo.x);
    expect(block(p, "location").box.y).toBeLessThan(block(p, "shotDate").box.y);
    const number = block(p, "number");
    expect(number.box.x + number.box.width).toBe(p.photo.x + p.photo.width);
    expect(number.box.y).toBeGreaterThanOrEqual(p.photo.y + p.photo.height);
  });

  it("hides the number with no Shutter Count and keeps the rest the same", () => {
    const full = gallery();
    const p = gallery({ ...counted, shutterCount: null });
    expect(texts(p)).toEqual(["Tokyo, Japan", "2024年7月"]);
    expect(p.height).toBe(full.height);
    expect(block(p, "location").box).toEqual(block(full, "location").box);
    expect(block(p, "shotDate").box).toEqual(block(full, "shotDate").box);
  });
});

describe("arrangementChanged", () => {
  it("is false for each Layout as the preset sets it", () => {
    for (const layout of ["classic", "postcard", "instant", "gallery", "spine"] as const) {
      expect(arrangementChanged({ ...DEFAULT_SETTINGS, ...layoutPreset(layout) })).toBe(false);
    }
  });

  it("ignores the Aspect Ratio and the Frame colour", () => {
    expect(arrangementChanged({ ...DEFAULT_SETTINGS, aspectRatio: "4:5", frameColor: "#000000" })).toBe(false);
  });

  it("is true after a Frame side, a Text Block or the Palette changes", () => {
    const base = { ...DEFAULT_SETTINGS, ...layoutPreset("postcard") };
    expect(arrangementChanged({ ...base, frame: { ...base.frame, top: 0.1 } })).toBe(true);
    expect(arrangementChanged({ ...base, textBlocks: base.textBlocks.slice(1) })).toBe(true);
    expect(arrangementChanged({ ...base, palette: null })).toBe(true);
  });
});
