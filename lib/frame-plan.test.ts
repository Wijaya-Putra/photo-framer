import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  FULL,
  MAX_CANVAS_PIXELS,
  TEXT_SIZES,
  atBase,
  pxAtBase,
  parseRatio,
  planFrame,
  type CaptionEdits,
  type Exif,
  type OutputWidth,
  type Rotation,
} from "./frame-plan";

// ExifReader descriptions of the README sample Photo.
const fujiExif: Exif = {
  Make: "FUJIFILM",
  Model: "X-M5",
  FocalLength: "45 mm",
  FNumber: "f/5.6",
  ExposureTime: "1/4000",
  ISOSpeedRatings: "1250",
};
const landscape = { width: 6000, height: 4000 };

const plan = (exif: Exif, overrides = {}, outputWidth = 1080) =>
  planFrame({
    photo: landscape,
    exif,
    settings: { ...DEFAULT_SETTINGS, ...overrides },
    outputWidth,
  });

describe("Caption", () => {
  it("has a Camera Line and an Exposure Line from the EXIF data", () => {
    const lines = plan(fujiExif).lines;
    expect(lines.map((l) => [l.prefix, l.text])).toEqual([
      ["Shot on ", "FUJIFILM X-M5"],
      ["", "45 mm  f/5.6  1/4000s  ISO1250"],
    ]);
  });

  it("leaves out the whole Camera Line, with 'Shot on', when the Photo has no camera name", () => {
    const lines = plan({ ...fujiExif, Make: undefined, Model: undefined }).lines;
    expect(lines.map((l) => l.text)).toEqual(["45 mm  f/5.6  1/4000s  ISO1250"]);
    expect(lines[0].prefix).toBe("");
  });

  it("leaves out the Exposure Line when the Photo has no exposure data", () => {
    const lines = plan({ Make: "FUJIFILM", Model: "X-M5" }).lines;
    expect(lines.map((l) => l.prefix + l.text)).toEqual(["Shot on FUJIFILM X-M5"]);
  });

  it("leaves out a line when the user hides all of its tags", () => {
    const lines = plan(fujiExif, { visibleTags: ["FocalLength", "ISOSpeedRatings"] }).lines;
    expect(lines.map((l) => l.prefix + l.text)).toEqual(["45 mm  ISO1250"]);
  });

  it("still frames a Photo with no EXIF data at all, with no Caption", () => {
    const p = plan({});
    expect(p.lines).toEqual([]);
    // Equal Frame on all four sides.
    expect(p.height).toBe(p.photo.y + p.photo.height + p.photo.y);
  });
});

describe("Caption edits", () => {
  const edited = (captionEdits: CaptionEdits, exif = fujiExif, overrides = {}) =>
    planFrame({
      photo: landscape,
      exif,
      captionEdits,
      settings: { ...DEFAULT_SETTINGS, ...overrides },
      outputWidth: 1080,
    }).lines.map((l) => l.prefix + l.text);

  it("uses the edited text, whatever the tag selection", () => {
    expect(edited({ camera: "Fuji X-M5", exposure: "45mm f/5.6" }, fujiExif, { visibleTags: [] })).toEqual([
      "Shot on Fuji X-M5",
      "45mm f/5.6",
    ]);
  });

  it("returns to the EXIF text when the user resets an edited line", () => {
    expect(edited({ camera: undefined, exposure: undefined })).toEqual([
      "Shot on FUJIFILM X-M5",
      "45 mm  f/5.6  1/4000s  ISO1250",
    ]);
  });

  it("makes the Camera Line, with 'Shot on', appear when the user types a camera name for a Photo with none", () => {
    expect(edited({ camera: "Leica M6" }, {})).toEqual(["Shot on Leica M6"]);
  });

  it("leaves out the whole Camera Line when the user empties the camera name", () => {
    for (const camera of ["", "   "]) {
      expect(edited({ camera }), JSON.stringify(camera)).toEqual(["45 mm  f/5.6  1/4000s  ISO1250"]);
    }
  });
});

describe("Geometry", () => {
  it("matches the old server output at the UI defaults", () => {
    // Old sharp route with padding 26, 1:1: 1080 x (26 + 1028 + 52 + 28 + 28).
    const p = plan(fujiExif);
    expect([p.width, p.height]).toEqual([1080, 1162]);
    expect(p.photo).toEqual({ x: 26, y: 26, width: 1028, height: 1028 });
    expect(p.lines.map((l) => [l.y, l.fontSize])).toEqual([
      [1106, 26],
      [1134, 16],
    ]);
  });

  it("scales every size with the output width", () => {
    const p = plan(fujiExif, {}, 2160);
    expect([p.width, p.height]).toEqual([2160, 2324]);
    expect(p.lines.map((l) => l.fontSize)).toEqual([52, 32]);
  });

  it("crops a landscape Photo from the centre", () => {
    // 6000 x 4000 into 1:1 keeps the middle 4000 x 4000.
    expect(plan(fujiExif).source).toEqual({ x: 1000, y: 0, width: 4000, height: 4000 });
  });

  it("crops a portrait Photo from the centre", () => {
    const p = planFrame({
      photo: { width: 3000, height: 4000 },
      exif: {},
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

  it("grows the height for a large font instead of clipping it", () => {
    // A 200 px Camera Line cannot fit in a 52 px gap.
    const big = plan(fujiExif, { cameraFontSize: 200 / 1080 });
    const photoBottom = big.photo.y + big.photo.height;
    expect(big.lines[0].y - photoBottom).toBeGreaterThanOrEqual(200);
    expect(big.height).toBeGreaterThan(plan(fujiExif).height);
  });

  it("keeps some Photo when the Frame is too wide", () => {
    const p = plan(fujiExif, { frameWidth: 0.6 });
    expect(p.photo.width).toBeGreaterThan(0);
  });
});

describe("Rotation", () => {
  const rotated = (rotation: Rotation, aspectRatio = "3:2") =>
    planFrame({
      photo: landscape,
      exif: {},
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
    planFrame({ photo, rotation, exif: {}, settings: { ...DEFAULT_SETTINGS, aspectRatio }, outputWidth: 1080 });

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
    planFrame({ photo, rotation, exif: fujiExif, settings: { ...DEFAULT_SETTINGS, aspectRatio }, outputWidth });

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
  const DARK = ["#1f2937", "#3f3f46"]; // Camera Line, Exposure Line
  const LIGHT = ["#f4f4f5", "#d4d4d8"];
  const framed = (frameColor: string) => plan(fujiExif, { frameColor });
  const textColors = (frameColor: string) => framed(frameColor).lines.map((l) => l.color);

  it("uses the chosen Frame colour", () => {
    expect(framed("#123456").frameColor).toBe("#123456");
    expect(plan(fujiExif).frameColor).toBe("#ffffff");
    // A value that is not #rrggbb falls back to the white Frame.
    expect(framed("red").frameColor).toBe("#ffffff");
    expect(textColors("red")).toEqual(DARK);
  });

  it("gives dark text on a white Frame and light text on a black Frame", () => {
    expect(textColors("#ffffff")).toEqual(DARK);
    expect(textColors("#000000")).toEqual(LIGHT);
  });

  it("gives the more readable text on a mid-tone Frame", () => {
    // WCAG contrast of the Camera Line: on #777777 light is 4.07:1 and dark 3.28:1; on #999999 dark is 5.15:1, light 2.59:1.
    expect(textColors("#777777")).toEqual(LIGHT);
    expect(textColors("#999999")).toEqual(DARK);
    // A saturated colour: pure yellow is bright, pure blue is dark.
    expect(textColors("#ffff00")).toEqual(DARK);
    expect(textColors("#0000ff")).toEqual(LIGHT);
  });
});

describe("Postcard", () => {
  const postcard = (
    postcardText = { location: "Tokyo, Japan", shotDate: "Saturday, 20 July 2024" },
    { colors = ["#ff0000", "#00ff00", "#0000ff"], outputWidth = 1080 as OutputWidth, photo = landscape } = {},
  ) =>
    planFrame({
      photo,
      exif: fujiExif,
      postcardText,
      palette: colors,
      settings: { ...DEFAULT_SETTINGS, layout: "postcard" },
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
    expect(p.verticalLines[0].x).toBe(p.width - frame);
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
    const [location, shotDate] = postcard().verticalLines;
    expect([location.text, location.bold, location.fontSize]).toEqual(["Tokyo, Japan", true, 40]);
    expect([shotDate.text, shotDate.bold, shotDate.fontSize]).toEqual(["Saturday, 20 July 2024", false, 18]);
    expect(shotDate.x).toBeLessThan(location.x - location.fontSize);
    // Both read from the top of the Photo, and stop before the Palette.
    expect([location.y, shotDate.y]).toEqual([26, 26]);
    const p = postcard();
    expect(location.y + location.maxLength).toBeLessThan(p.swatches[0].y);
  });

  it("leaves out an empty line", () => {
    const p = postcard({ location: " ", shotDate: "20 July" });
    expect(p.verticalLines.map((l) => l.text)).toEqual(["20 July"]);
    // The Shot Date moves to the outer edge.
    expect(p.verticalLines[0].x).toBe(p.width - p.photo.x);
  });

  it("shows only the Photo and the Palette with no Location and no Shot Date", () => {
    const p = postcard({ location: "", shotDate: "" });
    expect(p.verticalLines).toEqual([]);
    expect(p.swatches).toHaveLength(3);
  });

  it("has no Caption, and Classic has no Postcard text or Palette", () => {
    expect(postcard().lines).toEqual([]);
    const classic = plan(fujiExif);
    expect([classic.verticalLines, classic.swatches]).toEqual([[], []]);
  });

  it("gives dark text on a white Frame and light text on a black Frame", () => {
    const colors = (frameColor: string) =>
      planFrame({
        photo: landscape,
        exif: {},
        postcardText: { location: "Tokyo, Japan", shotDate: "20 July" },
        settings: { ...DEFAULT_SETTINGS, layout: "postcard", frameColor },
        outputWidth: 1080,
      }).verticalLines.map((l) => l.color);
    expect(colors("#ffffff")).toEqual(["#1f2937", "#3f3f46"]);
    expect(colors("#000000")).toEqual(["#f4f4f5", "#d4d4d8"]);
  });

  it("makes Full as wide as the cropped Photo", () => {
    const p = postcard(undefined, { outputWidth: FULL, photo: { width: 3000, height: 2000 } });
    expect(p.photo.width).toBe(2000);
    expect(p.reduced).toBe(false);
  });

  it("scales every size with the Download Width", () => {
    const p = postcard(undefined, { outputWidth: 2160 });
    expect(p.photo.x).toBe(52);
    expect(p.verticalLines.map((l) => l.fontSize)).toEqual([80, 36]);
  });
});

describe("text size dropdown items", () => {
  it("each item maps to the fraction atBase(px) and back to the same px", () => {
    for (const px of TEXT_SIZES) {
      expect(atBase(px)).toBe(px / 1080);
      expect(pxAtBase(atBase(px))).toBe(px);
    }
  });

  it("the Caption line defaults are dropdown items: 26 and 16", () => {
    expect(pxAtBase(DEFAULT_SETTINGS.cameraFontSize)).toBe(26);
    expect(pxAtBase(DEFAULT_SETTINGS.exposureFontSize)).toBe(16);
    expect(TEXT_SIZES).toContain(26);
    expect(TEXT_SIZES).toContain(16);
  });
});
