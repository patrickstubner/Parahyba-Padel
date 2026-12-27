import type { Locale } from '../i18n.ts';
import { readPhotoExif, type PhotoExif } from './exif.ts';

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_RAW_BYTES = 20 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_SOURCE_PIXELS = 80_000_000;
export const MAX_SOURCE_EDGE = 16_000;
/**
 * Near-lossless visual quality since v0.13.2: max 4096 px on the longest edge, WebP quality 0.95.
 * 12 MP phone photos (for example 4032 x 3024) are kept at their native resolution.
 */
export const MAX_EDGE = 4096;
export const WEBP_QUALITY = 0.95;
/**
 * Gentle fallback steps used only when the 0.95 encode is larger than MAX_UPLOAD_BYTES.
 * Each step lowers quality only as far as needed to fit under the 10 MB upload limit
 * (Cloudinary Free tier allows up to 10 MB per image).
 */
export const WEBP_FALLBACK_QUALITIES = [0.92, 0.88, 0.84, 0.78] as const;

export type PhotoPrepareError =
  | 'unsupported_type'
  | 'too_large'
  | 'dimensions_too_large'
  | 'decode_failed'
  | 'encode_failed'
  | 'compressed_too_large';

export interface PreparedPhoto {
  blob: Blob;
  mimeType: 'image/webp';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  exif: PhotoExif;
}

export class PhotoPrepareFailure extends Error {
  constructor(readonly code: PhotoPrepareError) {
    super(code);
  }
}

export function sniffImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateSourceFile(file: { size: number; type: string }, sniffed: string | null): PhotoPrepareError | null {
  if (file.size > MAX_RAW_BYTES) return 'too_large';
  if (file.size === 0) return 'decode_failed';
  const declared = file.type.toLowerCase();
  if (declared && !(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(declared) && declared !== 'image/jpg') {
    return 'unsupported_type';
  }
  if (!sniffed) return 'unsupported_type';
  return null;
}

export function scaledSize(width: number, height: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function decode(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // fall through to <img>
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('decode'));
      im.src = url;
    });
    return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

/** Reads EXIF first, then re-encodes to WebP on a canvas (which drops all original metadata). */
export async function preparePhotoForUpload(file: File): Promise<PreparedPhoto> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const problem = validateSourceFile(file, sniffImageType(head));
  if (problem) throw new PhotoPrepareFailure(problem);

  const exif = await readPhotoExif(file);

  let decoded: Awaited<ReturnType<typeof decode>>;
  try {
    decoded = await decode(file);
  } catch {
    throw new PhotoPrepareFailure('decode_failed');
  }
  try {
    const ow = decoded.width;
    const oh = decoded.height;
    if (!ow || !oh) throw new PhotoPrepareFailure('decode_failed');
    if (ow > MAX_SOURCE_EDGE || oh > MAX_SOURCE_EDGE || ow * oh > MAX_SOURCE_PIXELS) {
      throw new PhotoPrepareFailure('dimensions_too_large');
    }
    const { width, height } = scaledSize(ow, oh);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new PhotoPrepareFailure('encode_failed');
    // High-quality smoothing keeps faces and fine details crisp when downscaling.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);
    let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
    if (!blob || blob.type !== 'image/webp') throw new PhotoPrepareFailure('encode_failed');
    if (blob.size > MAX_UPLOAD_BYTES) {
      let fitted: Blob | null = null;
      for (const quality of WEBP_FALLBACK_QUALITIES) {
        const next = await canvasToBlob(canvas, 'image/webp', quality);
        if (!next || next.type !== 'image/webp') throw new PhotoPrepareFailure('encode_failed');
        if (next.size <= MAX_UPLOAD_BYTES) {
          fitted = next;
          break;
        }
      }
      if (!fitted) throw new PhotoPrepareFailure('compressed_too_large');
      blob = fitted;
    }
    return {
      blob,
      mimeType: 'image/webp',
      width,
      height,
      originalBytes: file.size,
      compressedBytes: blob.size,
      exif,
    };
  } finally {
    decoded.close();
  }
}

export function formatPhotoSize(bytes: number, locale: Locale): string {
  void locale;
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
