// Browser-only helpers for Photo files: read the EXIF data, make a thumbnail, save a download.
import ExifReader from "exifreader";

import { CAPTION_TAGS, type Exif } from "./frame-plan";
import { formatShotDate, gpsFromTags, type Gps } from "./location";

const THUMBNAIL_WIDTH = 200;

/** What the app reads from a Photo's EXIF data: the Caption tags, the GPS position and the Shot Date. */
export interface PhotoExif {
  exif: Exif;
  gps: Gps | null;
  shotDate: string; // "" when the Photo has none
}

export async function readExif(photo: File): Promise<PhotoExif> {
  try {
    // EXIF sits in the first 64 KB of a JPEG; reading only the head keeps big Photos off the main thread.
    // shortcut: other formats can store EXIF later in the file; read the whole file when such formats show no Caption.
    const tags = ExifReader.load(await photo.slice(0, 128 * 1024).arrayBuffer());
    const exif: Exif = {};
    for (const tag of CAPTION_TAGS) {
      const description = tags[tag]?.description;
      if (description) exif[tag] = String(description);
    }
    // The Ref tags as their raw "N"/"S"/"E"/"W" values; the coordinates as ExifReader's decimal degrees.
    const text = (tag: "GPSLatitude" | "GPSLongitude") => tags[tag]?.description?.toString();
    const ref = (tag: "GPSLatitudeRef" | "GPSLongitudeRef") => tags[tag]?.value?.toString();
    const gps = gpsFromTags({
      GPSLatitude: text("GPSLatitude"),
      GPSLatitudeRef: ref("GPSLatitudeRef"),
      GPSLongitude: text("GPSLongitude"),
      GPSLongitudeRef: ref("GPSLongitudeRef"),
    });
    return { exif, gps, shotDate: formatShotDate(tags.DateTimeOriginal?.description) };
  } catch (error) {
    // A Photo with no EXIF data still gets a Frame.
    console.info("No EXIF data found:", error);
    return { exif: {}, gps: null, shotDate: "" };
  }
}

// Decodes the Photo once at thumbnail size; a Photo the browser cannot decode throws here.
// createImageBitmap decodes off the main thread, so only the small canvas draw runs on it.
export async function makeThumbnail(photo: File): Promise<string> {
  const bitmap = await createImageBitmap(photo, {
    imageOrientation: "from-image",
    resizeWidth: THUMBNAIL_WIDTH,
    resizeQuality: "medium",
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
