import { describe, expect, it } from "vitest";
import { palette } from "./palette";

/** RGBA pixels: `count` pixels of each [r, g, b]. */
function pixels(...parts: [number, [number, number, number]][]): Uint8ClampedArray {
  const out: number[] = [];
  for (const [count, rgb] of parts) for (let i = 0; i < count; i++) out.push(...rgb, 255);
  return Uint8ClampedArray.from(out);
}

describe("Palette", () => {
  it("gives two Palette colours for a Photo of two colours, the largest on the left", () => {
    expect(palette(pixels([400, [0, 0, 255]], [600, [255, 0, 0]]))).toEqual(["#ff0000", "#0000ff"]);
  });

  it("counts near-identical blues as one colour", () => {
    expect(palette(pixels([500, [20, 40, 200]], [500, [26, 46, 208]]))).toHaveLength(1);
  });

  it("gives at most three Palette colours", () => {
    const four = pixels([300, [255, 0, 0]], [250, [0, 255, 0]], [250, [0, 0, 255]], [200, [255, 255, 0]]);
    expect(palette(four)).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
  });

  it("leaves out a colour that covers almost none of the Photo", () => {
    expect(palette(pixels([990, [255, 255, 255]], [10, [0, 0, 0]]))).toEqual(["#ffffff"]);
  });

  it("gives no Palette colours for no pixels", () => {
    expect(palette(new Uint8ClampedArray())).toEqual([]);
  });
});
