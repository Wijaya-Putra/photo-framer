import { describe, expect, it } from "vitest";
import { facesForText, fontFacesFor, type FontFaceRule, type FontFaceSource } from "./font-faces";

// Shaped like the CSSFontFaceRule objects that next/font puts in the page stylesheet.
const rule = (props: Record<string, string>, href: string | null = "https://app.test/_next/static/css/a.css"): FontFaceRule => ({
  style: { getPropertyValue: (name) => props[name] ?? "" },
  parentStyleSheet: { href },
});

const playfair = rule({
  "font-family": '"Playfair Display"',
  src: 'url("../media/playfair.woff2") format("woff2")',
  "font-weight": "400 900",
  "font-style": "normal",
  "unicode-range": "U+0000-00FF",
});
const playfairFallback = rule({ "font-family": '"Playfair Display Fallback"', src: 'local("Times New Roman")' });
const otherFont = rule({ "font-family": '"Dancing Script"', src: 'url("/x.woff2")' });

describe("fontFacesFor", () => {
  it("takes only the rules of the font's own family, not its fallback or other fonts", () => {
    const faces = fontFacesFor("'Playfair Display', 'Playfair Display Fallback'", [otherFont, playfairFallback, playfair]);
    expect(faces).toEqual([
      {
        family: "Playfair Display",
        source: 'url("https://app.test/_next/static/media/playfair.woff2") format("woff2")',
        weight: "400 900",
        style: "normal",
        unicodeRange: "U+0000-00FF",
      },
    ]);
  });

  it("makes every font URL absolute, so the worker can load it", () => {
    const local = rule({ "font-family": "Mono", src: "url(/_next/static/media/a.woff2), url('b.woff')" }, null);
    expect(fontFacesFor("Mono", [local], "https://app.test/page")[0].source).toBe(
      'url("https://app.test/_next/static/media/a.woff2"), url("https://app.test/b.woff")',
    );
  });

  it("gives the CSS defaults for descriptors that a rule leaves out", () => {
    const bare = rule({ "font-family": "Mono", src: 'url("/a.woff2")' });
    expect(fontFacesFor("Mono", [bare])[0]).toMatchObject({ weight: "normal", style: "normal", unicodeRange: "U+0-10FFFF" });
  });

  it("keeps every part of a font that the stylesheet splits by unicode-range", () => {
    // next/font gives a Japanese font such as Noto Serif JP over 100 rules of one family.
    const parts = ["U+0000-00FF", "U+3040-309F, U+30A0-30FF", "U+6771, U+4EAC"].map((range, i) =>
      rule({ "font-family": '"Noto Serif JP"', src: `url("/${i}.woff2")`,"unicode-range": range }),
    );
    const faces = fontFacesFor("'Noto Serif JP', 'Noto Serif JP Fallback'", [...parts, playfair]);
    expect(faces.map((f) => f.unicodeRange)).toEqual(["U+0000-00FF", "U+3040-309F, U+30A0-30FF", "U+6771, U+4EAC"]);
    expect(facesForText(faces, "Shot on 東京カメラ")).toEqual(faces);
    expect(facesForText(faces, "Shot on Fuji")).toEqual([faces[0]]);
  });

  it("finds nothing for a font with no rules", () => {
    expect(fontFacesFor("Missing", [playfair])).toEqual([]);
  });
});

describe("facesForText", () => {
  const face = (unicodeRange: string): FontFaceSource => ({
    family: "Noto Sans JP",
    source: `url("${unicodeRange}")`,
    weight: "normal",
    style: "normal",
    unicodeRange,
  });
  const latin = face("U+0000-00FF, U+0131, U+2000-206F");
  const kana = face("U+3040-309F");
  const cjkSlice = face("U+4E??");

  it("keeps only the faces that cover a character of the Caption", () => {
    expect(facesForText([latin, kana, cjkSlice], "Shot on FUJIFILM X-M5")).toEqual([latin]);
    expect(facesForText([latin, kana, cjkSlice], "ISO1250 ひ")).toEqual([latin, kana]);
  });

  it("reads single code points and ? wildcards", () => {
    expect(facesForText([latin], "ı")).toEqual([latin]); // U+0131
    expect(facesForText([cjkSlice], "一")).toEqual([cjkSlice]); // U+4E00
    expect(facesForText([cjkSlice], "丐")).toEqual([cjkSlice]); // U+4E10
    expect(facesForText([cjkSlice], "中")).toEqual([cjkSlice]); // U+4E2D
    expect(facesForText([cjkSlice], "日")).toEqual([]); // U+65E5
  });

  it("needs no face for an empty Caption", () => {
    expect(facesForText([latin, kana], "")).toEqual([]);
  });
});
