import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, LAYOUTS, addPalette, addTextBlock, layoutPreset } from "./frame-plan";
import { arrangementSaver, clearArrangement, loadArrangement, saveArrangement } from "./saved-arrangement";

const FONTS = ["sans", "script"];

/** A browser storage in memory. `text()` is everything in it. */
function memoryStorage() {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  return { open: () => storage, text: () => [...items.values()].join(), replace: (value: string) => items.forEach((_, key) => items.set(key, value)) };
}

describe("a saved Arrangement", () => {
  it("comes back with the Layout, the Frame sides, the Frame colour, the Text Blocks and the Palette", () => {
    const { open } = memoryStorage();
    const postcard = layoutPreset("postcard");
    const arrangement = {
      ...postcard,
      frameColor: "#12ab34",
      frame: { ...postcard.frame, top: 0.4, left: 0 },
      textBlocks: addTextBlock(postcard.textBlocks).map((b) => ({ ...b, along: 1.5, color: "#ff0000" })),
      palette: addPalette(),
    };
    saveArrangement(open, { ...DEFAULT_SETTINGS, ...arrangement });
    expect(loadArrangement(open, FONTS)).toEqual(arrangement);
  });

  it.each(LAYOUTS)("comes back for the %s Layout as picked", (layout) => {
    const { open } = memoryStorage();
    saveArrangement(open, { ...DEFAULT_SETTINGS, ...layoutPreset(layout) });
    expect(loadArrangement(open, FONTS)).toEqual({ frameColor: "#ffffff", ...layoutPreset(layout) });
  });

  it("leaves out every setting that is not part of the Arrangement", () => {
    const { open, text } = memoryStorage();
    const settings = { ...DEFAULT_SETTINGS, aspectRatio: "17:3", textEdits: { camera: "my edit" } };
    saveArrangement(open, settings);
    expect(text()).not.toContain("17:3");
    expect(text()).not.toContain("my edit");
  });

  it("is gone after a clear", () => {
    const { open, text } = memoryStorage();
    saveArrangement(open, DEFAULT_SETTINGS);
    clearArrangement(open);
    expect(loadArrangement(open, FONTS)).toBeNull();
    expect(text()).toBe("");
  });

  const [block, second] = DEFAULT_SETTINGS.textBlocks;
  const palette = addPalette();
  it.each<[string, object]>([
    ["an unknown Layout", { layout: "polaroid" }],
    ["no Frame sides", { frame: undefined }],
    ["a missing Frame side", { frame: { top: 0, right: 0, bottom: 0 } }],
    ["a Frame side past the slider", { frame: { ...DEFAULT_SETTINGS.frame, left: 0.5 } }],
    ["a negative Frame side", { frame: { ...DEFAULT_SETTINGS.frame, left: -0.1 } }],
    ["a colour name", { frameColor: "red" }],
    ["Text Blocks that are not a list", { textBlocks: {} }],
    ["a null Text Block", { textBlocks: [null] }],
    ["two Text Blocks with one id", { textBlocks: [block, { ...second, id: block.id }] }],
    ["a Font the app does not have", { textBlocks: [{ ...block, font: "comic" }] }],
    ["a text that is not a string", { textBlocks: [{ ...block, text: 5 }] }],
    ["a size of zero", { textBlocks: [{ ...block, size: 0 }] }],
    ["a size that is not a number", { textBlocks: [{ ...block, size: "16" }] }],
    ["an unknown Frame side", { textBlocks: [{ ...block, side: "middle" }] }],
    ["an unknown alignment", { textBlocks: [{ ...block, align: "left" }] }],
    ["an unknown weight", { textBlocks: [{ ...block, weight: "thin" }] }],
    ["a rotation of 45 degrees", { textBlocks: [{ ...block, rotation: 45 }] }],
    ["an unreadable text colour", { textBlocks: [{ ...block, color: "#12" }] }],
    ["a place along the side that is not a number", { textBlocks: [{ ...block, along: null }] }],
    ["no Palette setting", { palette: undefined }],
    ["a Palette with no size", { palette: { ...palette, size: undefined } }],
    ["a Palette on an unknown side", { palette: { ...palette, side: "middle" } }],
  ])("is discarded with %s", (_, change) => {
    const { open } = memoryStorage();
    saveArrangement(open, { ...DEFAULT_SETTINGS, ...change } as typeof DEFAULT_SETTINGS);
    expect(loadArrangement(open, FONTS)).toBeNull();
  });

  it("is discarded when another version of the app saved it", () => {
    const { open, text, replace } = memoryStorage();
    saveArrangement(open, DEFAULT_SETTINGS);
    const { version, ...rest } = JSON.parse(text());
    replace(JSON.stringify({ ...rest, version: version + 1 }));
    expect(loadArrangement(open, FONTS)).toBeNull();
    replace(JSON.stringify(rest));
    expect(loadArrangement(open, FONTS)).toBeNull();
  });

  it.each(["", "{oops", "null", "5", "[]", '{"version":1}', '{"version":1,"arrangement":null}'])("is discarded when the browser holds %j", (value) => {
    const { open, replace } = memoryStorage();
    saveArrangement(open, DEFAULT_SETTINGS);
    replace(value);
    expect(loadArrangement(open, FONTS)).toBeNull();
  });
});

describe("the Arrangement saver", () => {
  it("does not save the untouched defaults, also when it runs twice", () => {
    const { open, text } = memoryStorage();
    const saver = arrangementSaver(open, DEFAULT_SETTINGS);
    saver.save(DEFAULT_SETTINGS);
    saver.save(DEFAULT_SETTINGS);
    expect(text()).toBe("");
  });

  it("does not save the Arrangement again after a reset when only the Aspect Ratio changes", () => {
    const { open } = memoryStorage();
    const saver = arrangementSaver(open, DEFAULT_SETTINGS);
    saver.save({ ...DEFAULT_SETTINGS, frameColor: "#000000" });
    const reset = { ...DEFAULT_SETTINGS, ...layoutPreset("classic") };
    saver.reset(reset);
    saver.save(reset);
    const cropped = { ...reset, aspectRatio: "4:5" };
    saver.save(cropped);
    expect(loadArrangement(open, FONTS)).toBeNull();
    saver.save({ ...cropped, frameColor: "#000000" });
    expect(loadArrangement(open, FONTS)?.frameColor).toBe("#000000");
  });

  it("saves a change back to the default, so the older change does not return", () => {
    const { open } = memoryStorage();
    const saver = arrangementSaver(open, DEFAULT_SETTINGS);
    saver.save({ ...DEFAULT_SETTINGS, frameColor: "#000000" });
    saver.save({ ...DEFAULT_SETTINGS });
    expect(loadArrangement(open, FONTS)?.frameColor).toBe("#ffffff");
  });
});

describe("a browser storage that throws", () => {
  const fail = () => {
    throw new Error("storage");
  };
  it.each([
    ["when it opens", fail],
    ["when it is used", () => ({ getItem: fail, setItem: fail, removeItem: fail })],
  ])("causes no error %s", (_, open) => {
    expect(() => saveArrangement(open, DEFAULT_SETTINGS)).not.toThrow();
    expect(() => clearArrangement(open)).not.toThrow();
    expect(loadArrangement(open, FONTS)).toBeNull();
  });
});
