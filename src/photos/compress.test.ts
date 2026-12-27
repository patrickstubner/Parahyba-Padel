import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import {
  MAX_EDGE,
  MAX_UPLOAD_BYTES,
  WEBP_FALLBACK_QUALITIES,
  WEBP_QUALITY,
  PhotoPrepareFailure,
  preparePhotoForUpload,
  scaledSize,
} from './compress.ts';
import { MAX_PHOTO_EDGE } from '../../functions/lib/photos.ts';

const MB = 1024 * 1024;

interface DrawCall {
  width: number;
  height: number;
  smoothingEnabled: boolean;
  smoothingQuality: string;
}

let draws: DrawCall[] = [];
let qualities: number[] = [];
/** Size in bytes returned by the mocked encoder for a given quality. */
let sizeForQuality: (quality: number) => number = () => 400_000;
let sourceWidth = 4000;
let sourceHeight = 3000;

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalBitmap = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;

function jpegFile(): File {
  // Minimal JPEG header so the magic-byte sniffing accepts the file.
  const bytes = new Uint8Array(64);
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  return new File([bytes], 'photo.jpg', { type: 'image/jpeg' });
}

beforeEach(() => {
  draws = [];
  qualities = [];
  sizeForQuality = () => 400_000;
  sourceWidth = 4000;
  sourceHeight = 3000;
  (globalThis as { createImageBitmap?: unknown }).createImageBitmap = rs.fn(async () => ({
    width: sourceWidth,
    height: sourceHeight,
    close: () => undefined,
  }));
  URL.createObjectURL = rs.fn(() => 'blob:photo');
  URL.revokeObjectURL = rs.fn();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const canvasWidth = this.width;
    const canvasHeight = this.height;
    const ctx = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      drawImage: (_source: unknown, _x: number, _y: number, width: number, height: number) => {
        draws.push({
          width,
          height,
          smoothingEnabled: ctx.imageSmoothingEnabled,
          smoothingQuality: ctx.imageSmoothingQuality,
        });
        expect(canvasWidth).toBe(width);
        expect(canvasHeight).toBe(height);
      },
    };
    return ctx as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string, quality?: unknown) {
    const q = typeof quality === 'number' ? quality : 1;
    qualities.push(q);
    callback(new Blob([new Uint8Array(sizeForQuality(q))], { type: type ?? 'image/webp' }));
  };
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  (globalThis as { createImageBitmap?: unknown }).createImageBitmap = originalBitmap;
});

describe('photo compression quality (v0.13.1)', () => {
  it('uses a 2048 px edge and WebP quality 0.90', () => {
    expect(MAX_EDGE).toBe(2048);
    expect(WEBP_QUALITY).toBe(0.9);
    expect([...WEBP_FALLBACK_QUALITIES]).toEqual([0.84, 0.78, 0.72]);
  });

  it('matches the backend edge limit so 2048 px uploads are accepted', () => {
    expect(MAX_PHOTO_EDGE).toBe(2048);
    expect(MAX_PHOTO_EDGE).toBeGreaterThanOrEqual(MAX_EDGE);
  });

  it('scales large photos to 2048 px on the longest edge and keeps smaller ones', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 2048, height: 1536 });
    expect(scaledSize(3000, 4000)).toEqual({ width: 1536, height: 2048 });
    expect(scaledSize(1800, 1200)).toEqual({ width: 1800, height: 1200 });
  });

  it('draws with high-quality smoothing at 2048 px and encodes once at quality 0.90', async () => {
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(prepared.width).toBe(2048);
    expect(prepared.height).toBe(1536);
    expect(prepared.mimeType).toBe('image/webp');
    expect(draws).toEqual([{ width: 2048, height: 1536, smoothingEnabled: true, smoothingQuality: 'high' }]);
    expect(qualities).toEqual([0.9]);
  });

  it('steps down gently and stops at the first fallback quality that fits under 5 MB', async () => {
    sizeForQuality = (q) => (q >= 0.9 ? 6 * MB : q >= 0.84 ? 5.5 * MB : 4 * MB);
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(qualities).toEqual([0.9, 0.84, 0.78]);
    expect(prepared.compressedBytes).toBe(4 * MB);
  });

  it('uses the first fallback step when it already fits', async () => {
    sizeForQuality = (q) => (q >= 0.9 ? MAX_UPLOAD_BYTES + 1 : 4.5 * MB);
    await preparePhotoForUpload(jpegFile());
    expect(qualities).toEqual([0.9, 0.84]);
  });

  it('rejects the photo when even the lowest fallback step stays above 5 MB', async () => {
    sizeForQuality = () => 6 * MB;
    await expect(preparePhotoForUpload(jpegFile())).rejects.toMatchObject({ code: 'compressed_too_large' });
    expect(qualities).toEqual([0.9, 0.84, 0.78, 0.72]);
    await expect(preparePhotoForUpload(jpegFile())).rejects.toBeInstanceOf(PhotoPrepareFailure);
  });
});
