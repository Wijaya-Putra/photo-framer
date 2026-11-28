import { describe, expect, it } from "vitest";
import { framedFileName, framedFileNames, zipName } from "./download-name";

describe("framedFileName", () => {
  it("replaces the extension with -framed.jpg", () => {
    expect(framedFileName("DSCF0412.JPG")).toBe("DSCF0412-framed.jpg");
  });

  it("removes only the last extension of a name with several dots", () => {
    expect(framedFileName("trip.2026.beach.jpeg")).toBe(
      "trip.2026.beach-framed.jpg",
    );
  });

  it("keeps a name with no extension", () => {
    expect(framedFileName("beach")).toBe("beach-framed.jpg");
  });

  it("keeps a name that starts with a dot", () => {
    expect(framedFileName(".beach")).toBe(".beach-framed.jpg");
  });
});

describe("zipName", () => {
  it("is photo-framer-YYYY-MM-DD-<6 random chars>.zip, from the download date", () => {
    // Local time: the user's own date, also just after midnight.
    const name = zipName(new Date(2026, 0, 5, 0, 30));
    expect(name).toMatch(/^photo-framer-2026-01-05-[a-z0-9]{6}\.zip$/);
  });

  it("gives a new random part each time", () => {
    const date = new Date(2026, 10, 28);
    expect(new Set(Array.from({ length: 20 }, () => zipName(date))).size).toBe(20);
  });
});

describe("framedFileNames", () => {
  it("gives duplicate names -2, -3 in Batch order", () => {
    expect(framedFileNames(["a.jpg", "b.jpg", "a.png", "a.jpeg"])).toEqual([
      "a-framed.jpg",
      "b-framed.jpg",
      "a-framed-2.jpg",
      "a-framed-3.jpg",
    ]);
  });

  it("treats names that differ only in case as duplicates, as Windows and macOS do", () => {
    expect(framedFileNames(["IMG_1.JPG", "img_1.jpg"])).toEqual(["IMG_1-framed.jpg", "img_1-framed-2.jpg"]);
  });
});
