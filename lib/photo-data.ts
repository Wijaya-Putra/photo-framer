// The Photo data: what the app keeps of one Photo's EXIF data. A pure seam, so the file reading only loads the file.
import { gpsFromTags, type Gps } from "./location";
import { shutterCountFromTags } from "./shutter-count";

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

const text = (tag: Tag | undefined) => (tag?.description == null ? "" : String(tag.description).trim());

/** The Photo data from the tags of ExifReader. `file` is the bytes that ExifReader read; only the Sony Shutter Count needs them. */
export function photoData(tags: ExifTags, file: Uint8Array): PhotoData {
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
export const NO_PHOTO_DATA: PhotoData = photoData({}, new Uint8Array());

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
