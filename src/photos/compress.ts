import type { Locale } from '../i18n.ts';
import { readPhotoExif, type PhotoExif } from './exif.ts';

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_RAW_BYTES = 20 * 1024 * 1024;
/** Hard safety cap for the uploaded WebP (kept in sync with MAX_PHOTO_BYTES on the backend). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_SOURCE_PIXELS = 80_000_000;
export const MAX_SOURCE_EDGE = 16_000;
/** Largest edge kept for uploads since v0.13.3 (kept in sync with MAX_PHOTO_EDGE on the backend). */
export const MAX_EDGE = 1600;
/** Smaller edge tried when a detailed photo stays above the soft target at MAX_EDGE. */
export const FALLBACK_EDGE = 1280;
/** Approximate target size per photo (about 300 KB). */
export const TARGET_BYTES = 300 * 1024;
/** Soft upper bound for photos whose source is larger than SMALL_SOURCE_BYTES. */
export const TARGET_SOFT_MAX_BYTES = 350 * 1024;
/** Sources up to this size take the gentle path and are not compressed towards the target. */
export const SMALL_SOURCE_BYTES = 300 * 1024;
/** Soft upper bound for the gentle path, so an already small photo is not bloated much. */
export const SMALL_SOFT_MAX_BYTES = 350 * 1024;

/** Gentle path: high quality first, then small steps only if the result exceeds SMALL_SOFT_MAX_BYTES. */
export const SMALL_QUALITIES = [0.92, 0.88, 0.84, 0.8] as const;
/** Adaptive path at MAX_EDGE: start high and step down gently while above TARGET_SOFT_MAX_BYTES. */
export const LARGE_QUALITIES = [0.82, 0.76, 0.7, 0.64] as const;
/** Adaptive path at FALLBACK_EDGE for very detailed photos. */
export const FALLBACK_EDGE_QUALITIES = [0.76, 0.7, 0.64] as const;
/** Last resort when even the lowest step stays above MAX_UPLOAD_BYTES. */
export const HARD_LIMIT_QUALITIES = [0.6, 0.5] as const;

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

interface Rendered {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

/** Draws the decoded photo scaled to maxEdge with high-quality smoothing (this drops all original metadata). */
function renderAt(source: CanvasImageSource, ow: number, oh: number, maxEdge: number): Rendered {
  const { width, height } = scaledSize(ow, oh, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoPrepareFailure('encode_failed');
  // High-quality smoothing keeps faces and fine details crisp when downscaling.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return { canvas, width, height };
}

async function encodeWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await canvasToBlob(canvas, 'image/webp', quality);
  if (!blob || blob.type !== 'image/webp') throw new PhotoPrepareFailure('encode_failed');
  return blob;
}

interface Candidate {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Encodes the rendered photo at each quality in order and stops at the first result
 * that is at most softMax bytes. Returns that result, or the smallest result seen.
 */
async function encodeTowards(
  rendered: Rendered,
  qualities: readonly number[],
  softMax: number,
): Promise<{ fit: Candidate | null; smallest: Candidate }> {
  let smallest: Candidate | null = null;
  for (const quality of qualities) {
    const blob = await encodeWebp(rendered.canvas, quality);
    const candidate = { blob, width: rendered.width, height: rendered.height };
    if (!smallest || blob.size < smallest.blob.size) smallest = candidate;
    if (blob.size <= softMax) return { fit: candidate, smallest };
  }
  return { fit: null, smallest: smallest as Candidate };
}

/**
 * Smart target of about 300 KB (v0.13.3):
 * - Sources up to 300 KB keep their resolution (up to 1600 px) and are encoded gently at 0.92,
 *   stepping down only if the WebP exceeds 350 KB.
 * - Larger sources start at 1600 px / 0.82 and step down through 0.76, 0.70 and 0.64 while above
 *   350 KB; if still above, 1280 px is tried at 0.76, 0.70 and 0.64.
 * - If nothing reaches the soft bound, the smallest result is used, as long as it is within 5 MB.
 */
async function compressTowardsTarget(
  source: CanvasImageSource,
  ow: number,
  oh: number,
  sourceBytes: number,
): Promise<Candidate> {
  const gentle = sourceBytes <= SMALL_SOURCE_BYTES;
  const base = renderAt(source, ow, oh, MAX_EDGE);
  let result: Candidate;

  if (gentle) {
    const attempt = await encodeTowards(base, SMALL_QUALITIES, SMALL_SOFT_MAX_BYTES);
    result = attempt.fit ?? attempt.smallest;
  } else {
    const first = await encodeTowards(base, LARGE_QUALITIES, TARGET_SOFT_MAX_BYTES);
    if (first.fit) {
      result = first.fit;
    } else {
      let smallest = first.smallest;
      const longest = Math.max(base.width, base.height);
      if (longest > FALLBACK_EDGE) {
        const smaller = renderAt(source, ow, oh, FALLBACK_EDGE);
        const second = await encodeTowards(smaller, FALLBACK_EDGE_QUALITIES, TARGET_SOFT_MAX_BYTES);
        if (second.fit) return second.fit;
        if (second.smallest.blob.size < smallest.blob.size) smallest = second.smallest;
      }
      result = smallest;
    }
  }

  if (result.blob.size > MAX_UPLOAD_BYTES) {
    const rendered =
      Math.max(result.width, result.height) === Math.max(base.width, base.height)
        ? base
        : renderAt(source, ow, oh, FALLBACK_EDGE);
    const last = await encodeTowards(rendered, HARD_LIMIT_QUALITIES, MAX_UPLOAD_BYTES);
    if (!last.fit) throw new PhotoPrepareFailure('compressed_too_large');
    result = last.fit;
  }
  return result;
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
    const chosen = await compressTowardsTarget(decoded.source, ow, oh, file.size);
    return {
      blob: chosen.blob,
      mimeType: 'image/webp',
      width: chosen.width,
      height: chosen.height,
      originalBytes: file.size,
      compressedBytes: chosen.blob.size,
      exif,
    };
  } finally {
    decoded.close();
  }
}

export const MAX_SPONSOR_LOGO_RAW_BYTES = 10 * 1024 * 1024;
export const MAX_SPONSOR_LOGO_EDGE = 600;
export const MAX_SPONSOR_LOGO_UPLOAD_BYTES = 1 * 1024 * 1024;
export const SPONSOR_LOGO_SOFT_MAX_BYTES = 120 * 1024;

export interface PreparedSponsorLogo {
  blob: Blob;
  mimeType: 'image/webp';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

/**
 * Validates JPEG/PNG/WebP magic bytes (rejecting SVG and other formats), scales down to logo dimensions,
 * and re-encodes to WebP via canvas (stripping EXIF/metadata while keeping transparency).
 */
export async function prepareSponsorLogo(file: File): Promise<PreparedSponsorLogo> {
  if (file.size > MAX_SPONSOR_LOGO_RAW_BYTES) throw new PhotoPrepareFailure('too_large');
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const problem = validateSourceFile(file, sniffImageType(head));
  if (problem) throw new PhotoPrepareFailure(problem);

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
    const base = renderAt(decoded.source, ow, oh, MAX_SPONSOR_LOGO_EDGE);
    const attempt = await encodeTowards(base, [0.9, 0.84, 0.76, 0.68, 0.58], SPONSOR_LOGO_SOFT_MAX_BYTES);
    const chosen = attempt.fit ?? attempt.smallest;
    if (chosen.blob.size > MAX_SPONSOR_LOGO_UPLOAD_BYTES) {
      throw new PhotoPrepareFailure('compressed_too_large');
    }
    return {
      blob: chosen.blob,
      mimeType: 'image/webp',
      width: chosen.width,
      height: chosen.height,
      originalBytes: file.size,
      compressedBytes: chosen.blob.size,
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
