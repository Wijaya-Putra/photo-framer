import { describe, expect, it } from "vitest";
import { NO_PHOTO_DATA, formatShotDate, photoData } from "./photo-data";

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

// A maker note: the header bytes, then one IFD with entries of [tag, type, value bytes (up to 4)].
type Entry = [tag: number, type: number, value: number[]];
const makerNote = (header: number[], ifdAt: number, little: boolean, entries: Entry[]) => {
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const bytes = [...header];
  while (bytes.length < ifdAt) bytes.push(0);
  bytes.push(...u16(entries.length));
  for (const [tag, type, value] of entries) {
    const count = type === 3 ? value.length / 2 : type === 4 ? 1 : value.length;
    bytes.push(...u16(tag), ...u16(type), ...(little ? [count, 0, 0, 0] : [0, 0, 0, count]), ...value, ...Array(4 - value.length).fill(0));
  }
  return bytes;
};
const u32 = (n: number, little: boolean) => {
  const b = [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return little ? b.reverse() : b;
};
const withMakerNote = (bytes: number[]) => ({ MakerNote: { value: bytes, description: "[Raw maker note data]" } });
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const shutterCount = (tags: Parameters<typeof photoData>[0]) => photoData(tags).shutterCount;

describe("Shutter Count", () => {
  it("reads the Nikon count: tag 0x00a7 of the TIFF-style maker note", () => {
    // ExifTool Nikon.pm, MakerNoteNikon: header "Nikon\0\x02" then a TIFF header at byte 10; tag 0x00a7 ShutterCount is int32u.
    const header = [...ascii("Nikon"), 0, 2, 0, 0, 0, ...ascii("MM"), 0, 42, 0, 0, 0, 8];
    const note = makerNote(header, 18, false, [[0x00a7, 4, u32(12345, false)]]);
    expect(shutterCount(withMakerNote(note))).toBe(12345);
    const little = makerNote([...ascii("Nikon"), 0, 2, 0, 0, 0, ...ascii("II"), 42, 0, 8, 0, 0, 0], 18, true, [[0x00a7, 4, u32(77, true)]]);
    expect(shutterCount(withMakerNote(little))).toBe(77);
  });

  it("gives none for the Nikon \"n/a\" value", () => {
    const header = [...ascii("Nikon"), 0, 2, 0, 0, 0, ...ascii("MM"), 0, 42, 0, 0, 0, 8];
    expect(shutterCount(withMakerNote(makerNote(header, 18, false, [[0x00a7, 4, u32(4294965247, false)]])))).toBeNull();
  });

  it("reads the Fujifilm count: tag 0x1438 ImageCount, low 15 bits", () => {
    // ExifTool FujiFilm.pm: 0x1438 ImageCount int16u, value & 0x7fff. Header "FUJIFILM", then the IFD offset as little-endian int32.
    const header = [...ascii("FUJIFILM"), 12, 0, 0, 0];
    const note = makerNote(header, 12, true, [[0x1050, 3, [0, 0]], [0x1438, 3, [0x39, 0x80 | 0x30]]]);
    expect(shutterCount(withMakerNote(note))).toBe(0x3039 & 0x7fff);
    expect(shutterCount(withMakerNote(makerNote(header, 12, true, [[0x1438, 3, [0, 0x80]]])))).toBeNull();
  });

  it("reads the Pentax count: tag 0x005d, decrypted with the Date and Time", () => {
    // ExifTool Pentax.pm CryptShutterCount: count = raw ^ Date ^ (0xffffffff - Time), all big-endian;
    // Date 0x0006 is undef[4] (2024-07-20), Time 0x0007 is undef[3] (14:03:00) that is padded with a zero byte.
    const date = [0x07, 0xe8, 7, 20];
    const time = [14, 3, 0];
    const key = (0x07e80714 ^ (0xffffffff - 0x0e030000)) >>> 0;
    const raw = (12345 ^ key) >>> 0;
    const entries: Entry[] = [[0x0006, 7, date], [0x0007, 7, time], [0x005d, 7, u32(raw, false)]];
    // "AOC\0" + byte order, IFD at 6 (K-series DSLRs); "PENTAX \0" + byte order, IFD at 10 (Q, WG).
    expect(shutterCount(withMakerNote(makerNote([...ascii("AOC"), 0, ...ascii("MM")], 6, false, entries)))).toBe(12345);
    expect(shutterCount(withMakerNote(makerNote([...ascii("PENTAX "), 0, ...ascii("II")], 10, true, entries)))).toBe(12345);
  });

  it("gives none for a Pentax Photo with no Date or Time, or with a count of zero", () => {
    const head = [...ascii("AOC"), 0, ...ascii("MM")];
    expect(shutterCount(withMakerNote(makerNote(head, 6, false, [[0x005d, 7, [0, 0, 0, 1]]])))).toBeNull();
    const zero = u32((0x07e80714 ^ (0xffffffff - 0x0e030000)) >>> 0, false);
    expect(shutterCount(withMakerNote(makerNote(head, 6, false, [[0x0006, 7, [7, 232, 7, 20]], [0x0007, 7, [14, 3, 0]], [0x005d, 7, zero]])))).toBeNull();
  });

  it("gives none, with no error, for other cameras and for bad maker notes", () => {
    expect(shutterCount({})).toBeNull();
    expect(shutterCount(withMakerNote(ascii("Apple iOS\0\0\x01MM")))).toBeNull();
    expect(shutterCount(withMakerNote([...ascii("Nikon"), 0, 2, 0, 0]))).toBeNull(); // cut short
    expect(shutterCount({ MakerNote: { value: 5 } })).toBeNull();
    expect(shutterCount(withMakerNote([...ascii("FUJIFILM"), 255, 255, 0, 0]))).toBeNull(); // IFD outside the data
    expect(NO_PHOTO_DATA.shutterCount).toBeNull();
  });
});
