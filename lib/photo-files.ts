// Browser-only helpers for Photo files: read the EXIF data, make a thumbnail, save a download.
import ExifReader from "exifreader";

import { NO_PHOTO_DATA, photoData, type PhotoData } from "./photo-data";

const THUMBNAIL_WIDTH = 200;

/** Loads the head of the Photo and gives the Photo data; a Photo with no EXIF data gets empty data. */
export async function readExif(photo: File): Promise<PhotoData> {
  try {
    // EXIF sits in the first 64 KB of a JPEG; reading only the head keeps big Photos off the main thread.
    // shortcut: other formats can store EXIF later in the file; read the whole file when such formats show no Fields.
    const head = await photo.slice(0, 128 * 1024).arrayBuffer();
    return photoData(ExifReader.load(head), new Uint8Array(head));
  } catch (error) {
    // A Photo with no EXIF data still gets a Frame.
    console.info("No EXIF data found:", error);
    return NO_PHOTO_DATA;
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
