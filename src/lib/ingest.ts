import exifr from "exifr";
import { addPhoto, patchPhoto } from "./db";
import { reverseGeocode } from "./geocode";
import { newId } from "./id";
import type { Photo } from "./types";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const THUMBNAIL_WIDTH = 640;

export const isHeic = (file: { name: string; type: string }) =>
  /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type);

/** Never enlarges: small images keep their size. */
export function fitWithin(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const fingerprint = (p: { name: string; size: number }) => `${p.name}\u0000${p.size}`;

async function readMetadata(file: File) {
  let takenAt = file.lastModified;
  let gps: Photo["gps"];
  try {
    const tags = await exifr.parse(file, ["DateTimeOriginal"]);
    if (tags?.DateTimeOriginal instanceof Date) takenAt = tags.DateTimeOriginal.getTime();
  } catch {
    // No readable EXIF (common for screenshots and PNGs).
  }
  try {
    const found = await exifr.gps(file);
    if (Number.isFinite(found?.latitude) && Number.isFinite(found?.longitude)) {
      gps = { lat: found.latitude, lon: found.longitude };
    }
  } catch {
    // No GPS block.
  }
  return { takenAt, gps };
}

async function decode(file: File): Promise<{ bitmap: ImageBitmap; display?: Blob }> {
  try {
    return { bitmap: await createImageBitmap(file, { imageOrientation: "from-image" }) };
  } catch (error) {
    if (!isHeic(file)) throw error;
    // The CSP build of heic-to works without 'unsafe-eval'.
    const { heicTo } = await import("heic-to/csp");
    const display = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
    return { bitmap: await createImageBitmap(display), display };
  }
}

async function makeThumbnail(bitmap: ImageBitmap): Promise<Blob> {
  // Sized by width so portrait photos stay sharp on the canvas.
  const side = THUMBNAIL_WIDTH * Math.max(1, bitmap.height / bitmap.width);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, side);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make a thumbnail"))), "image/jpeg", 0.85),
  );
}

export async function ingestFile(file: File, options: { placeNames: boolean }): Promise<Photo> {
  if (file.size > MAX_FILE_BYTES) throw new Error("larger than 50 MB");
  const { takenAt, gps } = await readMetadata(file);
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error("not an image this browser can read");
  }
  const { bitmap, display } = decoded;
  try {
    const photo: Photo = {
      id: newId(),
      name: file.name,
      takenAt,
      addedAt: Date.now(),
      width: bitmap.width,
      height: bitmap.height,
      type: file.type || (isHeic(file) ? "image/heic" : "image/jpeg"),
      size: file.size,
      thumbnail: await makeThumbnail(bitmap),
      gps,
    };
    await addPhoto(photo, { id: photo.id, file, display });
    // Not awaited: the lookup is rate limited and must not hold up the upload.
    if (options.placeNames && gps) void lookUpPlace(photo.id, gps);
    return photo;
  } finally {
    bitmap.close();
  }
}

export async function lookUpPlace(id: string, gps: NonNullable<Photo["gps"]>) {
  const location = await reverseGeocode(gps);
  if (location) await patchPhoto(id, { location });
}
