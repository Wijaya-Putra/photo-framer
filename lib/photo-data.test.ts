import { describe, expect, it } from "vitest";
import { NO_PHOTO_DATA, formatShotDate, photoData as photoDataOf, type ExifTags } from "./photo-data";

// Only the Shutter Count reads the file, see shutter-count.test.ts.
const photoData = (tags: ExifTags) => photoDataOf(tags, new Uint8Array());

// ExifReader-shaped tags of the README sample Photo: each tag has a value and a description.
const proTags = {
  Make: { value: ["FUJIFILM"], description: "FUJIFILM" },
  Model: { value: ["X-Pro3"], description: "X-Pro3" },
  LensModel: { value: ["XF23mmF1.4 R"], description: "XF23mmF1.4 R" },
  FocalLength: { value: [23, 1], description: "23 mm" },
  FNumber: { value: [28, 10], description: "f/2.8" },
  ExposureTime: { value: [1, 3800], description: "1/3800" },
  ISOSpeedRatings: { value: 640, description: "640" },
  DateTimeOriginal: { value: ["2024:07:20 14:03:00"], description: "2024:07:20 14:03:00" },
  GPSLatitude: { value: [], description: "35.6812" },
  GPSLatitudeRef: { value: ["N"], description: "North latitude" },
  GPSLongitude: { value: [], description: "139.7671" },
  GPSLongitudeRef: { value: ["E"], description: "East longitude" },
  Orientation: { value: 1, description: "top-left" },
};

describe("Photo data", () => {
  it("formats each Field for reading", () => {
    expect(photoData(proTags).fields).toEqual({
      Make: "FUJIFILM",
      Model: "X-Pro3",
      Lens: "XF23mmF1.4 R",
      Focal: "23mm",
      Aperture: "f/2.8",
      Shutter: "1/3800s",
      ISO: "ISO640",
    });
  });

  it("leaves out a Field the Photo has no tag for", () => {
    expect(photoData({ Model: proTags.Model }).fields).toEqual({ Model: "X-Pro3" });
    expect(photoData({}).fields).toEqual({});
  });

  it("falls back to the Lens tag when there is no LensModel", () => {
    expect(photoData({ Lens: { value: "35mm F2", description: "35mm F2" } }).fields.Lens).toBe("35mm F2");
  });

  it("keeps every raw tag, so a later Field needs no new reading", () => {
    expect(photoData(proTags).tags).toBe(proTags);
    expect(photoData(proTags).tags.Orientation?.description).toBe("top-left");
  });

  it("keeps the Shot Date and the GPS position", () => {
    const data = photoData(proTags);
    expect(data.shotDate).toBe("2024:07:20 14:03:00");
    expect(data.gps).toEqual({ latitude: 35.6812, longitude: 139.7671 });
    expect(photoData({}).gps).toBeNull();
    expect(photoData({}).shotDate).toBe("");
  });

  it("has no Shutter Count for a Photo with no EXIF data", () => {
    expect(NO_PHOTO_DATA.shutterCount).toBeNull();
  });
});

describe("Shot Date formats", () => {
  const date = "2024:07:20 14:03:00";

  it("gives the long form by default", () => {
    expect(formatShotDate(date)).toBe("Saturday, 20 July 2024");
  });

  it("gives the other formats", () => {
    expect(formatShotDate(date, "MMMM yyyy")).toBe("July 2024");
    expect(formatShotDate(date, "yyyy年M月")).toBe("2024年7月");
    expect(formatShotDate(date, "yyyy.MM.dd")).toBe("2024.07.20");
    expect(formatShotDate(date, "dd")).toBe("20");
    expect(formatShotDate("2024:07:05 00:00:00", "dd")).toBe("05");
  });

  it("is empty for a value that is not an EXIF date", () => {
    for (const bad of [undefined, "", "0000:00:00 00:00:00", "2024:13:01 00:00:00", "garbage"]) {
      expect(formatShotDate(bad), String(bad)).toBe("");
    }
  });
});
