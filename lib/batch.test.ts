import { describe, expect, it } from "vitest";
import { MAX_BATCH_SIZE, fitToBatch, isHeic, rotatePhoto, selectionAfterRemove } from "./batch";

describe("fitToBatch", () => {
  it("takes every Photo while the Batch has room", () => {
    expect(fitToBatch(["a", "b"], 3)).toEqual({ accepted: ["a", "b"], rejectedCount: 0 });
  });

  it("rejects the 21st Photo", () => {
    expect(MAX_BATCH_SIZE).toBe(20);
    expect(fitToBatch(["a", "b"], 19)).toEqual({ accepted: ["a"], rejectedCount: 1 });
  });
});

describe("isHeic", () => {
  it("knows HEIC by type or by name, because some browsers give no type", () => {
    expect(isHeic({ name: "IMG_1.HEIC", type: "" })).toBe(true);
    expect(isHeic({ name: "x", type: "image/heif" })).toBe(true);
    expect(isHeic({ name: "IMG_1.jpg", type: "image/jpeg" })).toBe(false);
  });
});

describe("selectionAfterRemove", () => {
  it("keeps the Selected Photo when another Photo goes", () => {
    expect(selectionAfterRemove(["a", "b", "c"], "a", "c")).toBe("c");
  });

  it("selects the next Photo when the Selected Photo goes", () => {
    expect(selectionAfterRemove(["a", "b", "c"], "b", "b")).toBe("c");
  });

  it("selects the previous Photo when the last Photo goes", () => {
    expect(selectionAfterRemove(["a", "b", "c"], "c", "c")).toBe("b");
  });

  it("selects nothing when the only Photo goes", () => {
    expect(selectionAfterRemove(["a"], "a", "a")).toBeNull();
  });
});

describe("rotatePhoto", () => {
  const batch = [
    { id: "a", rotation: 0 as const },
    { id: "b", rotation: 90 as const },
  ];

  it("turns only the given Photo; the other Photos stay the same objects", () => {
    const after = rotatePhoto(batch, "b", 90);
    expect(after.map((p) => p.rotation)).toEqual([0, 180]);
    expect(after[0]).toBe(batch[0]);
  });

  it("wraps past 270° to 0° and past 0° to 270°", () => {
    expect(rotatePhoto(rotatePhoto(batch, "b", 90), "b", 90)[1].rotation).toBe(270);
    expect(rotatePhoto(batch, "a", -90)[0].rotation).toBe(270);
    expect(rotatePhoto([{ id: "a", rotation: 270 as const }], "a", 90)[0].rotation).toBe(0);
  });
});
