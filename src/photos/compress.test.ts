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
import { MAX_PHOTO_BYTES, MAX_PHOTO_EDGE } from '../../functions/lib/photos.ts';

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

describe('photo compression quality (v0.13.2)', () => {
  it('uses a 4096 px edge, WebP quality 0.95 and a 10 MB upload limit', () => {
    expect(MAX_EDGE).toBe(4096);
    expect(WEBP_QUALITY).toBe(0.95);
    expect(MAX_UPLOAD_BYTES).toBe(10 * MB);
    expect([...WEBP_FALLBACK_QUALITIES]).toEqual([0.92, 0.88, 0.84, 0.78]);
  });

  it('matches the backend limits so 4096 px and up to 10 MB uploads are accepted', () => {
    expect(MAX_PHOTO_EDGE).toBe(4096);
    expect(MAX_PHOTO_EDGE).toBeGreaterThanOrEqual(MAX_EDGE);
    expect(MAX_PHOTO_BYTES).toBe(MAX_UPLOAD_BYTES);
  });

  it('keeps 12 MP phone photos at native resolution and scales larger photos to 4096 px', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 4000, height: 3000 });
    expect(scaledSize(4032, 3024)).toEqual({ width: 4032, height: 3024 });
    expect(scaledSize(3024, 4032)).toEqual({ width: 3024, height: 4032 });
    expect(scaledSize(8064, 6048)).toEqual({ width: 4096, height: 3072 });
    expect(scaledSize(6048, 8064)).toEqual({ width: 3072, height: 4096 });
    expect(scaledSize(1800, 1200)).toEqual({ width: 1800, height: 1200 });
  });

  it('draws a 12 MP photo at native size with high-quality smoothing and encodes once at quality 0.95', async () => {
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(prepared.width).toBe(4000);
    expect(prepared.height).toBe(3000);
    expect(prepared.mimeType).toBe('image/webp');
    expect(draws).toEqual([{ width: 4000, height: 3000, smoothingEnabled: true, smoothingQuality: 'high' }]);
    expect(qualities).toEqual([0.95]);
  });

  it('scales a 48 MP photo to 4096 px on the longest edge', async () => {
    sourceWidth = 8064;
    sourceHeight = 6048;
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(prepared.width).toBe(4096);
    expect(prepared.height).toBe(3072);
    expect(draws).toEqual([{ width: 4096, height: 3072, smoothingEnabled: true, smoothingQuality: 'high' }]);
  });

  it('accepts a 0.95 encode between 5 MB and 10 MB without stepping down', async () => {
    sizeForQuality = () => 6 * MB;
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(qualities).toEqual([0.95]);
    expect(prepared.compressedBytes).toBe(6 * MB);
  });

  it('steps down gently and stops at the first fallback quality that fits under 10 MB', async () => {
    sizeForQuality = (q) => (q >= 0.95 ? 11 * MB : q >= 0.92 ? 10.5 * MB : 9 * MB);
    const prepared = await preparePhotoForUpload(jpegFile());
    expect(qualities).toEqual([0.95, 0.92, 0.88]);
    expect(prepared.compressedBytes).toBe(9 * MB);
  });

  it('uses the first fallback step when it already fits', async () => {
    sizeForQuality = (q) => (q >= 0.95 ? MAX_UPLOAD_BYTES + 1 : 9.5 * MB);
    await preparePhotoForUpload(jpegFile());
    expect(qualities).toEqual([0.95, 0.92]);
  });

  it('rejects the photo when even the lowest fallback step stays above 10 MB', async () => {
    sizeForQuality = () => 11 * MB;
    await expect(preparePhotoForUpload(jpegFile())).rejects.toMatchObject({ code: 'compressed_too_large' });
    expect(qualities).toEqual([0.95, 0.92, 0.88, 0.84, 0.78]);
    await expect(preparePhotoForUpload(jpegFile())).rejects.toBeInstanceOf(PhotoPrepareFailure);
  });
});
