// The Caption font, from the page to the render worker.
// next/font puts @font-face rules in the page stylesheet, but a worker cannot see the page fonts.
// So the page reads those rules and the worker loads the same files into its own font set.

/** The parts of a CSSFontFaceRule this module reads. */
export interface FontFaceRule {
  style: { getPropertyValue(property: string): string };
  parentStyleSheet: { href: string | null } | null;
}

/** One @font-face of the Caption font, ready for `new FontFace(family, source, descriptors)`. */
export interface FontFaceSource {
  family: string;
  source: string;
  weight: string;
  style: string;
  unicodeRange: string;
}

const unquote = (name: string) => name.trim().replace(/^['"]|['"]$/g, "");

/**
 * The @font-face rules of the first family in `fontFamily` (as next/font gives it, for example
 * "'Playfair Display', 'Playfair Display Fallback'"), with every URL made absolute.
 */
export function fontFacesFor(
  fontFamily: string,
  rules: Iterable<FontFaceRule>,
  baseUrl = globalThis.location?.href,
): FontFaceSource[] {
  const family = unquote(fontFamily.split(",")[0]);
  const faces: FontFaceSource[] = [];
  for (const rule of rules) {
    const get = (property: string) => rule.style.getPropertyValue(property).trim();
    if (unquote(get("font-family")) !== family) continue;
    // A CSS URL is relative to its stylesheet; the worker would read it relative to the worker script.
    const base = rule.parentStyleSheet?.href ?? baseUrl;
    const source = get("src").replace(
      /url\(\s*(['"]?)(.*?)\1\s*\)/g,
      (_, _quote, url: string) => `url("${new URL(url, base).href}")`,
    );
    faces.push({
      family,
      source,
      weight: get("font-weight") || "normal",
      style: get("font-style") || "normal",
      unicodeRange: get("unicode-range") || "U+0-10FFFF",
    });
  }
  return faces;
}

/** The [low, high] code point ranges of a CSS unicode-range, such as "U+0000-00FF, U+0131, U+4??". */
function codePointRanges(unicodeRange: string): [number, number][] {
  return unicodeRange.split(",").map((part) => {
    const hex = part.trim().replace(/^U\+/i, "");
    if (hex.includes("?")) return [parseInt(hex.replace(/\?/g, "0"), 16), parseInt(hex.replace(/\?/g, "F"), 16)];
    const [low, high = low] = hex.split("-");
    return [parseInt(low, 16), parseInt(high, 16)];
  });
}

/**
 * The faces that cover at least one character of `text`. A font such as Noto Sans JP has over
 * 100 faces, one per slice of Unicode, so the worker loads only the slices the Caption needs, as a page does.
 */
export function facesForText(faces: readonly FontFaceSource[], text: string): FontFaceSource[] {
  const codePoints = [...new Set(text)].map((c) => c.codePointAt(0)!);
  return faces.filter((face) => {
    const ranges = codePointRanges(face.unicodeRange);
    return codePoints.some((cp) => ranges.some(([low, high]) => cp >= low && cp <= high));
  });
}

/** Every @font-face rule in the page stylesheets. Browser only. */
export function fontFaceRulesInDocument(): FontFaceRule[] {
  const rules: FontFaceRule[] = [];
  for (const sheet of document.styleSheets) {
    let sheetRules: CSSRuleList;
    try {
      sheetRules = sheet.cssRules;
    } catch {
      continue; // A cross-origin stylesheet hides its rules; next/font serves its CSS from this origin.
    }
    for (const rule of sheetRules) if (rule instanceof CSSFontFaceRule) rules.push(rule);
  }
  return rules;
}
