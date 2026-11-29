// The Palette: the main colours of the cropped Photo, as a pure function of its pixels. See GLOSSARY.md.

const MAX_SWATCHES = 3;
/** Colours closer than this (RGB distance, 0 to 441) count as one. */
const SAME_COLOUR = 64;
/** A colour group smaller than this part of the Photo is not a main colour. */
const MIN_SHARE = 0.05;

interface Group {
  count: number;
  r: number; // sums over the pixels in the group
  g: number;
  b: number;
}

const mean = (g: Group) => [g.r / g.count, g.g / g.count, g.b / g.count];
const hex = (g: Group) => "#" + mean(g).map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** Up to three clearly different colours of RGBA `pixels`, as "#rrggbb", the largest group first. */
export function palette(pixels: ArrayLike<number>): string[] {
  // Count the pixels in coarse colour buckets (16 levels per channel), so the grouping below stays fast.
  const buckets = new Map<number, Group>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }

  // Biggest buckets first: each joins the first group of a similar colour, or starts a new group.
  const groups: Group[] = [];
  for (const bucket of [...buckets.values()].sort((a, b) => b.count - a.count)) {
    const [r, g, b] = mean(bucket);
    const near = groups.find((group) => {
      const [gr, gg, gb] = mean(group);
      return Math.hypot(r - gr, g - gg, b - gb) < SAME_COLOUR;
    });
    if (!near) groups.push({ ...bucket });
    else {
      near.count += bucket.count;
      near.r += bucket.r;
      near.g += bucket.g;
      near.b += bucket.b;
    }
  }

  const total = pixels.length / 4;
  return groups
    .filter((g) => g.count >= total * MIN_SHARE)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_SWATCHES)
    .map(hex);
}
