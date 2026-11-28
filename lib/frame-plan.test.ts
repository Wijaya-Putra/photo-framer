import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, planFrame, type Exif, type Rotation } from "./frame-plan";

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
