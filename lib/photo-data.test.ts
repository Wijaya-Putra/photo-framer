import ExifReader from "exifreader";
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

// A small Sony JPEG head: SOI, then APP1 with "Exif\0\0" and a little-endian TIFF: IFD0 (Model, Exif IFD), Exif IFD (MakerNote),
// and the maker note with "SONY DSC \0\0\0" and one tag 0x9050. The value offset counts from the TIFF header (ExifTool MakerNotes.pm
// sets no Base for MakerNoteSony). The block has filler (0xff) up to `position`, then the enciphered bytes.
const sonyJpeg = (model: string, position: number, enciphered: number[], { tag = 0x9050, moved = 0 } = {}) => {
  const le16 = (n: number) => [n & 255, n >> 8];
  const entry = (id: number, type: number, count: number, value: number) => [...le16(id), ...le16(type), ...u32(count, true), ...u32(value, true)];
  const block = [...Array(position).fill(0xff), ...enciphered];
  const noteAt = 8 + 30 + 16 + 18;
  const note = [...ascii("SONY DSC "), 0, 0, 0, ...le16(1), ...entry(tag, 7, block.length, noteAt + 26 + moved), ...block];
  const tiff = [
    ...ascii("II"), 42, 0, ...u32(8, true),
    ...le16(2), ...entry(0x0110, 2, 16, 38), ...entry(0x8769, 4, 1, 54), ...u32(0, true),
    ...ascii(model.padEnd(16, "\0")),
    ...le16(1), ...entry(0x927c, 7, note.length, noteAt), ...u32(0, true),
    ...note,
  ];
  const length = tiff.length + 8;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...ascii("Exif"), 0, 0, ...tiff, 0xff, 0xd9]);
};
const sonyCount = (file: Uint8Array<ArrayBuffer>) => photoData(ExifReader.load(file.buffer), file).shutterCount;

// 12345 is 0x003039, stored low byte first with a flag byte (0x02) on top: 39 30 00 02.
// The enciphered bytes are read from the substitution table in ExifTool Sony.pm, not made with the decoder here.
const SONY_12345 = [0xba, 0x24, 0x00, 0x08];

describe("Sony Shutter Count", () => {
  it("reads the count from the enciphered block, through the offset from the TIFF header", () => {
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, SONY_12345))).toBe(12345);
  });

  it("finds the count at the position of each group of models", () => {
    // [Model, position] from the conditions and tables of Tag9050a to Tag9050d in ExifTool Sony.pm.
    const models: [string, number][] = [
      ["ILCE-7", 0x32], ["ILCE-7M2", 0x32], ["ILCE-6000", 0x32], ["ILCA-77M2", 0x32], ["NEX-7", 0x32], ["SLT-A99V", 0x32],
      ["ILCE-6100A", 0x3a], ["ILCE-7RM4A", 0x3a], ["ILCE-7C", 0x3a], ["ILCE-9M2", 0x3a], ["ILCA-99M2", 0x3a], ["ZV-E10", 0x3a],
      ["ILCE-1", 0x3a], ["ILCE-7M4", 0x3a], ["ILCE-7RM5", 0x3a], ["ILCE-7SM3", 0x3a], ["ILME-FX3", 0x3a], ["ILME-FX30", 0x3a],
      ["ILCE-6700", 0x0a], ["ILCE-7CM2", 0x0a], ["ILCE-7CR", 0x0a], ["ILME-FX2", 0x0a],
    ];
    for (const [model, position] of models) expect(sonyCount(sonyJpeg(model, position, SONY_12345)), model).toBe(12345);
  });

  it("gives none, with no error, for the other Sony models", () => {
    const others = ["ILCE-1M2", "ILCE-7RM6", "ILCE-7M5", "ILCE-9M3", "ZV-E1", "ZV-E10M2", "ZV-1", "DSC-RX100M7", "DSLR-A900", "NEX-5", "SLT-A33", ""];
    for (const model of others) {
      // A block with a readable count at every position, so only the Model can refuse it.
      const block = Array.from({ length: 64 }, () => 0x08);
      expect(sonyCount(sonyJpeg(model, 0, block)), model).toBeNull();
    }
  });

  it("keeps the bytes from 249 up, which the cipher does not change", () => {
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, [0xfa, 0x00, 0x00, 0x00]))).toBe(250);
  });

  it("gives none, with no error, for a zero count and for a bad maker note", () => {
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, [0, 0, 0, 0x08]))).toBeNull();
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, SONY_12345, { tag: 0x9400 }))).toBeNull(); // no 0x9050
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, [0xba, 0x24]))).toBeNull(); // cut short
    expect(sonyCount(sonyJpeg("ILCE-7M3", 0x3a, SONY_12345, { moved: 5000 }))).toBeNull(); // the block is outside the maker note
    const file = sonyJpeg("ILCE-7M3", 0x3a, SONY_12345);
    expect(shutterCount(ExifReader.load(file.buffer))).toBeNull(); // no file bytes to place the maker note
  });
});
