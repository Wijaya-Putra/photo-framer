import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, layoutPreset } from "./frame-plan";
import { addTextBlock, insertAtCursor, resetSettings } from "./text-blocks";

describe("insertAtCursor", () => {
  it("puts the insert at the cursor and moves the cursor after it", () => {
    expect(insertAtCursor("Shot on ", 8, 8, "{Model}")).toEqual({ text: "Shot on {Model}", cursor: 15 });
  });

  it("replaces the selected text", () => {
    expect(insertAtCursor("a XX b", 2, 4, "{ISO}")).toEqual({ text: "a {ISO} b", cursor: 7 });
  });
});

describe("addTextBlock", () => {
  it("adds a visible Text Block with an id that no other Text Block has", () => {
    const blocks = addTextBlock(addTextBlock(layoutPreset("classic").textBlocks));
    const ids = blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(4);
    expect(blocks.at(-1)!.text).not.toBe("");
  });
});

describe("resetSettings", () => {
  it("returns the Text Blocks of the current Layout, not of Classic", () => {
    const edited = { ...DEFAULT_SETTINGS, ...layoutPreset("postcard"), aspectRatio: "4:5", textBlocks: [] };
    const reset = resetSettings(edited);
    expect(reset.layout).toBe("postcard");
    expect(reset.textBlocks).toEqual(layoutPreset("postcard").textBlocks);
    expect(reset.aspectRatio).toBe(DEFAULT_SETTINGS.aspectRatio);
  });
});
