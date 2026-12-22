// The Photo data: what the app keeps of one Photo's EXIF data. A pure seam, so the file reading only loads the file.
import { gpsFromTags, type Gps } from "./location";

/** The Fields that come straight from a Photo's EXIF data. {ShotDate} and {Location} have their own sources. */
export const PHOTO_FIELDS = ["Make", "Model", "Lens", "Focal", "Aperture", "Shutter", "ISO"] as const;
export type PhotoField = (typeof PHOTO_FIELDS)[number];

/** One tag as ExifReader gives it. */
interface Tag {
  value?: unknown;
  description?: unknown;
}
/** The tags of ExifReader.load, or a sample of them. */
export type ExifTags = Record<string, Tag | undefined>;

export interface PhotoData {
  /** The Fields formatted for reading, without the ones the Photo has no data for. */
  fields: Partial<Record<PhotoField, string>>;
  /** EXIF DateTimeOriginal ("2024:07:20 14:03:00"), or "". Format it with formatShotDate. */
  shotDate: string;
  gps: Gps | null;
  /** The Shutter Count from the maker's own data (Nikon, Fujifilm, Pentax/Ricoh, Sony), or null when the Photo has none. */
  shutterCount: number | null;
  /** Every EXIF tag of the Photo, as ExifReader gave them. A new Field reads from here. */
  tags: ExifTags;
}

// The Shutter Count lives in the maker note, which ExifReader gives as raw bytes in the tag "MakerNote".
// Sources: ExifTool tag documentation (exiftool.org/TagNames/Nikon.html, FujiFilm.html, Pentax.html, Sony.html) and the
// ExifTool source (lib/Image/ExifTool/MakerNotes.pm, Nikon.pm, FujiFilm.pm, Pentax.pm, Sony.pm), checked 2026-12.
// The Nikon, Fujifilm and Pentax tags hold at most 4 bytes, so each sits in the entry itself and no offset base is needed.
// The Sony tag holds a block elsewhere in the maker note, see sonyShutterCount.
// shortcut: the Fujifilm tag is ExifTool's ImageCount and the Pentax count is only checked against the ExifTool formula; check with real files.

/** The 4-byte value of tag `wanted` in the IFD at `ifd` of the maker note, as [bytes, little-endian], or undefined. */
function ifdValue(note: number[], ifd: number, little: boolean, wanted: number): number[] | undefined {
  const u16 = (at: number) => (little ? note[at] | (note[at + 1] << 8) : (note[at] << 8) | note[at + 1]);
  const entries = u16(ifd);
  for (let i = 0; i < entries; i++) {
    const at = ifd + 2 + i * 12;
    if (at + 12 > note.length) return undefined;
    if (u16(at) === wanted) return note.slice(at + 8, at + 12);
  }
  return undefined;
}

const matches = (note: number[], prefix: string) => [...prefix].every((c, i) => note[i] === c.charCodeAt(0));
const u32 = (bytes: number[], little: boolean) => (little ? bytes.reduceRight((n, b) => n * 256 + b, 0) : bytes.reduce((n, b) => n * 256 + b, 0));

// Sony puts the count in the enciphered block of tag 0x9050, as int32u little-endian; only the low 24 bits are the count.
// The Model alone picks the position in the block. A Sony model that is not here has no Shutter Count.
const SONY_COUNT_POSITIONS: [model: RegExp, position: number][] = [
  // Tag9050a. Some of these models start again from 0 after 65535.
  [/^(ILCA-(68|77M2)|ILCE-(3000|3500|5000|5100|6000|7|7M2|7R|7S|QX1)|NEX-(3N|5N|5T|6|7|F3|VG20E|VG30E|VG900)|SLT-A(37|57|58|65V?|77V?|99V?))\b/, 0x32],
  // Tag9050b. Photos taken with Silent Shooting do not count.
  [/^(ILCE-(6100A?|6300|6400A?|6500|6600|7C|7M3|7RM2|7RM3A?|7RM4A?|7SM2|9|9M2)|ILCA-99M2|ZV-E10)\b/, 0x3a],
  // Tag9050c. As Tag9050b; the FX30 matches as an FX3, as in ExifTool.
  [/^(ILCE-(1\b|7M4|7RM5|7SM3)|ILME-FX3)/, 0x3a],
  // Tag9050d. These count mechanical shutter actuations only, so the count can be lower than the number of photos taken.
  [/^(ILCE-(6700|7CM2|7CR)|ILME-FX2)\b/, 0x0a],
];

// The cipher turns each byte b below 249 into b * b * b % 249 and keeps 249-255. This is the way back.
const SONY_DECIPHER = Array.from({ length: 256 }, (_, b) => b);
for (let b = 0; b < 249; b++) SONY_DECIPHER[(b * b * b) % 249] = b;

/** Where the maker note starts, counted from the TIFF header, or undefined. ExifReader does not give this, so it comes from the file. */
function sonyNoteOffset(file: Uint8Array): number | undefined {
  // Each byte becomes one character, so a position in the text is a position in the file.
  const text = new TextDecoder("latin1").decode(file);
  const note = text.indexOf("SONY DSC \0");
  const exif = text.lastIndexOf("Exif\0\0", note);
  return note < 0 || exif < 0 ? undefined : note - (exif + 6);
}

function sonyShutterCount(note: number[], model: string, file: Uint8Array): number | undefined {
  const position = SONY_COUNT_POSITIONS.find(([models]) => models.test(model))?.[1];
  const noteOffset = sonyNoteOffset(file);
  // The maker note of these models is little-endian, with the IFD at byte 12.
  const pointer = ifdValue(note, 12, true, 0x9050);
  if (position === undefined || noteOffset === undefined || !pointer) return undefined;
  // shortcut: the pointer counts from the TIFF header, so a program that moved the maker note without a new pointer gives a wrong
  // count or none; find the block from the end of the IFD when such files show up. Not checked with real files.
  const at = u32(pointer, true) - noteOffset + position;
  if (at < 0 || at + 4 > note.length) return undefined;
  return u32(note.slice(at, at + 3).map((b) => SONY_DECIPHER[b]), true);
}

function makerShutterCount(note: number[], model: string, file: Uint8Array): number | null {
  // The byte order of a TIFF-style maker note: "II" is little-endian, "MM" big-endian.
  const order = (at: number) => (note[at] === 73 ? true : note[at] === 77 ? false : undefined);
  let count: number | undefined;
  if (matches(note, "Nikon\0\x02")) {
    // Nikon: a TIFF header at byte 10 (order, 42, IFD offset from byte 10). Tag 0x00a7 ShutterCount, int32u. 4294965247 means "n/a".
    const little = order(10);
    if (little === undefined) return null;
    const ifd = 10 + u32(note.slice(14, 18), little);
    const value = ifdValue(note, ifd, little, 0x00a7);
    count = value && u32(value, little);
  } else if (matches(note, "FUJIFILM")) {
    // Fujifilm: always little-endian; the IFD offset is at byte 8, from the start of the maker note. Tag 0x1438 ImageCount, int16u & 0x7fff.
    const value = ifdValue(note, u32(note.slice(8, 12), true), true, 0x1438);
    count = value && (value[0] | (value[1] << 8)) & 0x7fff;
  } else if (matches(note, "AOC\0") || matches(note, "PENTAX \0")) {
    // Pentax and Ricoh Pentax: "AOC\0" has the byte order at 4 and the IFD at 6; "PENTAX \0" has them at 8 and 10.
    const at = note[0] === 65 ? 4 : 8;
    const little = order(at);
    if (little === undefined) return null;
    const date = ifdValue(note, at + 2, little, 0x0006);
    const time = ifdValue(note, at + 2, little, 0x0007);
    const raw = ifdValue(note, at + 2, little, 0x005d);
    if (!date || !time || !raw) return null;
    // The count is stored big-endian, XOR the Date and (0xffffffff - Time), and the Time has 3 bytes (a zero byte pads it).
    count = (u32(raw, false) ^ u32(date, false) ^ (0xffffffff - u32([...time.slice(0, 3), 0], false))) >>> 0;
  } else if (matches(note, "SONY DSC \0")) {
    count = sonyShutterCount(note, model, file);
  }
  // A count of 0 is no count, and a value far above any shutter life is a wrong decode.
  return count !== undefined && count > 0 && count < 10_000_000 ? count : null;
}

const shutterCountFromTags = (tags: ExifTags, file: Uint8Array): number | null => {
  const note = tags.MakerNote?.value;
  if (!Array.isArray(note)) return null;
  try {
    return makerShutterCount(note, text(tags.Model), file);
  } catch {
    return null;
  }
};

const text = (tag: Tag | undefined) => (tag?.description == null ? "" : String(tag.description).trim());

/** The Photo data from the tags of ExifReader. `file` is the bytes that ExifReader read; only the Sony Shutter Count needs them. */
export function photoData(tags: ExifTags, file = new Uint8Array()): PhotoData {
  const raw = (name: string) => tags[name]?.value?.toString();
  const formatted: Record<PhotoField, string> = {
    Make: text(tags.Make),
    Model: text(tags.Model),
    Lens: text(tags.LensModel) || text(tags.Lens),
    // ExifReader writes "23 mm"; the Field is "23mm".
    Focal: text(tags.FocalLength).replace(/\s+mm$/, "mm"),
    Aperture: text(tags.FNumber),
    Shutter: text(tags.ExposureTime) && `${text(tags.ExposureTime)}s`,
    ISO: text(tags.ISOSpeedRatings) && `ISO${text(tags.ISOSpeedRatings)}`,
  };
  return {
    fields: Object.fromEntries(Object.entries(formatted).filter(([, value]) => value)),
    shotDate: text(tags.DateTimeOriginal),
    // The coordinates as ExifReader's decimal degrees; the Ref as its raw "N"/"S"/"E"/"W" or its description.
    gps: gpsFromTags({
      GPSLatitude: text(tags.GPSLatitude),
      GPSLatitudeRef: raw("GPSLatitudeRef") ?? text(tags.GPSLatitudeRef),
      GPSLongitude: text(tags.GPSLongitude),
      GPSLongitudeRef: raw("GPSLongitudeRef") ?? text(tags.GPSLongitudeRef),
    }),
    shutterCount: shutterCountFromTags(tags, file),
    tags,
  };
}

/** The data of a Photo with no EXIF data. */
export const NO_PHOTO_DATA: PhotoData = photoData({});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The Shot Date format of {ShotDate} with no format after the colon. */
export const LONG_SHOT_DATE = "EEEE, d MMMM yyyy";

/**
 * The Shot Date from EXIF DateTimeOriginal ("2024:07:20 14:03:00") in a format of these letters: yyyy, MMMM, MM, M, dd, d, EEEE.
 * Other characters stay as typed. Gives "" for a missing or invalid date.
 */
// Camera local time with no time-zone change, so the date is read as UTC and never shifts a day.
export function formatShotDate(dateTimeOriginal: string | undefined, format = LONG_SHOT_DATE): string {
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(dateTimeOriginal ?? "");
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects month 13, day 0 and the "0000:00:00" that some cameras write.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  const parts: Record<string, string> = {
    yyyy: String(year),
    MMMM: MONTHS[month - 1],
    MM: String(month).padStart(2, "0"),
    M: String(month),
    dd: String(day).padStart(2, "0"),
    d: String(day),
    EEEE: WEEKDAYS[date.getUTCDay()],
  };
  return format.replace(/yyyy|MMMM|MM|M|dd|d|EEEE/g, (token) => parts[token]);
}
