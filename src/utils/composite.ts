import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { ImageFormat, Skia, SkImage, SkSurface } from '@shopify/react-native-skia';

/** Longest side of the saved photo; larger photos are scaled down to keep memory in check. */
const MAX_SIDE = 4096;
const JPEG_QUALITY = 92;

function decode(b64: string): SkImage {
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(b64));
  if (!img) throw new Error('Could not decode image');
  return img;
}

/**
 * Re-saves a picked photo as an upright JPEG. Gallery photos may be stored sideways with an
 * EXIF orientation flag, or as HEIC; Skia draws raw pixels, so normalise first.
 */
export async function normalizePhoto(uri: string): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
  return out.uri;
}

/**
 * Draws the stamp onto the photo's original pixels and returns a JPEG (base64).
 *
 * The photo is decoded straight from its file — it is never rendered through a view or
 * screenshotted, so nothing (fades, opacity, backgrounds) can dim or tint it.
 * `stampPng` is a transparent PNG of the stamp, as wide as the photo's layout width.
 */
export function compositeStamp(photoB64: string, stampPngB64: string): { base64: string; width: number; height: number } {
  const photo = decode(photoB64);
  const stamp = decode(stampPngB64);

  const k = Math.min(1, MAX_SIDE / Math.max(photo.width(), photo.height()));
  const w = Math.round(photo.width() * k);
  const h = Math.round(photo.height() * k);

  const surface: SkSurface | null = Skia.Surface.Make(w, h);
  if (!surface) throw new Error('Could not create drawing surface');
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  paint.setAntiAlias(true);

  canvas.drawImageRect(photo, Skia.XYWHRect(0, 0, photo.width(), photo.height()), Skia.XYWHRect(0, 0, w, h), paint);

  // Stamp spans the full photo width, anchored to the bottom (its PNG already includes the margins)
  const stampH = (stamp.height() * w) / stamp.width();
  canvas.drawImageRect(stamp, Skia.XYWHRect(0, 0, stamp.width(), stamp.height()), Skia.XYWHRect(0, h - stampH, w, stampH), paint);

  surface.flush();
  const base64 = surface.makeImageSnapshot().encodeToBase64(ImageFormat.JPEG, JPEG_QUALITY);
  if (!base64) throw new Error('Could not encode photo');
  return { base64, width: w, height: h };
}

export async function readBase64(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
}
