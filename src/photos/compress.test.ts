import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import {
  FALLBACK_EDGE,
  FALLBACK_EDGE_QUALITIES,
  HARD_LIMIT_QUALITIES,
  LARGE_QUALITIES,
  MAX_EDGE,
  MAX_UPLOAD_BYTES,
  SMALL_QUALITIES,
  TARGET_BYTES,
  TARGET_SOFT_MAX_BYTES,
  PhotoPrepareFailure,
  preparePhotoForUpload,
  scaledSize,
} from './compress.ts';
import { MAX_PHOTO_BYTES, MAX_PHOTO_EDGE } from '../../functions/lib/photos.ts';

const KB = 1024;
const MB = 1024 * KB;

interface DrawCall {
  width: number;
  height: number;
  smoothingEnabled: boolean;
  smoothingQuality: string;
}

interface EncodeCall {
  quality: number;
  edge: number;
  size: number;
}

let draws: DrawCall[] = [];
let encodes: EncodeCall[] = [];
/** Size in bytes returned by the mocked encoder for a given quality and longest canvas edge. */
let sizeFor: (quality: number, edge: number) => number = () => 250 * KB;
let sourceWidth = 4000;
let sourceHeight = 3000;

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalBitmap = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;

function jpegFile(size = 64): File {
  // Minimal JPEG header so the magic-byte sniffing accepts the file, padded to the requested size.
  const bytes = new Uint8Array(Math.max(64, size));
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  return new File([bytes], 'photo.jpg', { type: 'image/jpeg' });
}

const largeFile = () => jpegFile(2 * MB);
const smallFile = () => jpegFile(200 * KB);

const qualities = () => encodes.map((e) => e.quality);
const edges = () => encodes.map((e) => e.edge);

beforeEach(() => {
  draws = [];
  encodes = [];
  sizeFor = () => 250 * KB;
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
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, callback: BlobCallback, type?: string, quality?: unknown) {
    const q = typeof quality === 'number' ? quality : 1;
    const size = sizeFor(q, Math.max(this.width, this.height));
    encodes.push({ quality: q, edge: Math.max(this.width, this.height), size });
    callback(new Blob([new Uint8Array(size)], { type: type ?? 'image/webp' }));
  };
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  (globalThis as { createImageBitmap?: unknown }).createImageBitmap = originalBitmap;
});

describe('smart photo target of about 300 KB (v0.13.3)', () => {
  it('uses 1600 px, a 1280 px fallback edge, a 300 KB target, a 350 KB soft bound and a 5 MB limit', () => {
    expect(MAX_EDGE).toBe(1600);
    expect(FALLBACK_EDGE).toBe(1280);
    expect(TARGET_BYTES).toBe(300 * KB);
    expect(TARGET_SOFT_MAX_BYTES).toBe(350 * KB);
    expect(MAX_UPLOAD_BYTES).toBe(5 * MB);
    expect([...SMALL_QUALITIES]).toEqual([0.92, 0.88, 0.84, 0.8]);
    expect([...LARGE_QUALITIES]).toEqual([0.82, 0.76, 0.7, 0.64]);
    expect([...FALLBACK_EDGE_QUALITIES]).toEqual([0.76, 0.7, 0.64]);
    expect([...HARD_LIMIT_QUALITIES]).toEqual([0.6, 0.5]);
  });

  it('matches the backend limits so 1600 px and up to 5 MB uploads are accepted', () => {
    expect(MAX_PHOTO_EDGE).toBe(1600);
    expect(MAX_PHOTO_EDGE).toBeGreaterThanOrEqual(MAX_EDGE);
    expect(MAX_PHOTO_BYTES).toBe(5 * MB);
    expect(MAX_PHOTO_BYTES).toBe(MAX_UPLOAD_BYTES);
  });

  it('scales photos to 1600 px on the longest edge and never upscales smaller photos', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(scaledSize(8064, 6048)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(1800, 1200)).toEqual({ width: 1600, height: 1067 });
    expect(scaledSize(1200, 900)).toEqual({ width: 1200, height: 900 });
    expect(scaledSize(4000, 3000, FALLBACK_EDGE)).toEqual({ width: 1280, height: 960 });
  });

  describe('small sources up to 300 KB', () => {
    it('keeps up to 1600 px and encodes once at the gentle quality 0.92', async () => {
      sizeFor = () => 280 * KB;
      const prepared = await preparePhotoForUpload(smallFile());
      expect(prepared.width).toBe(1600);
      expect(prepared.height).toBe(1200);
      expect(prepared.mimeType).toBe('image/webp');
      expect(prepared.blob.type).toBe('image/webp');
      expect(prepared.originalBytes).toBe(200 * KB);
      expect(prepared.compressedBytes).toBe(280 * KB);
      expect(qualities()).toEqual([0.92]);
      expect(draws).toEqual([{ width: 1600, height: 1200, smoothingEnabled: true, smoothingQuality: 'high' }]);
    });

    it('treats a source of exactly 300 KB as small', async () => {
      sizeFor = () => 300 * KB;
      await preparePhotoForUpload(jpegFile(TARGET_BYTES));
      expect(qualities()).toEqual([0.92]);
    });

    it('keeps a small photo that is not downscaled at its own resolution', async () => {
      sourceWidth = 1200;
      sourceHeight = 900;
      sizeFor = () => 150 * KB;
      const prepared = await preparePhotoForUpload(smallFile());
      expect(prepared.width).toBe(1200);
      expect(prepared.height).toBe(900);
      expect(qualities()).toEqual([0.92]);
    });

    it('steps down gently only while the result exceeds 350 KB', async () => {
      sizeFor = (q) => (q >= 0.92 ? 420 * KB : q >= 0.88 ? 370 * KB : 330 * KB);
      const prepared = await preparePhotoForUpload(smallFile());
      expect(qualities()).toEqual([0.92, 0.88, 0.84]);
      expect(edges()).toEqual([1600, 1600, 1600]);
      expect(prepared.compressedBytes).toBe(330 * KB);
    });

    it('keeps the smallest gentle result when every step stays above 350 KB', async () => {
      sizeFor = (q) => Math.round(600 * KB * q);
      const prepared = await preparePhotoForUpload(smallFile());
      expect(qualities()).toEqual([0.92, 0.88, 0.84, 0.8]);
      expect(prepared.compressedBytes).toBe(Math.round(600 * KB * 0.8));
    });
  });

  describe('larger sources above 300 KB', () => {
    it('encodes at 1600 px and quality 0.82 when that already fits under 350 KB', async () => {
      sizeFor = () => 290 * KB;
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82]);
      expect(prepared.width).toBe(1600);
      expect(prepared.compressedBytes).toBe(290 * KB);
      expect(draws).toEqual([{ width: 1600, height: 1200, smoothingEnabled: true, smoothingQuality: 'high' }]);
    });

    it('steps down at 1600 px and stops at the first step of at most 350 KB', async () => {
      sizeFor = (q) => (q >= 0.82 ? 520 * KB : q >= 0.76 ? 410 * KB : 340 * KB);
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76, 0.7]);
      expect(edges()).toEqual([1600, 1600, 1600]);
      expect(prepared.compressedBytes).toBe(340 * KB);
      expect(prepared.width).toBe(1600);
    });

    it('accepts a result of exactly 350 KB', async () => {
      sizeFor = (q) => (q >= 0.82 ? 500 * KB : TARGET_SOFT_MAX_BYTES);
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76]);
      expect(prepared.compressedBytes).toBe(TARGET_SOFT_MAX_BYTES);
    });

    it('falls back to 1280 px when 1600 px stays above 350 KB', async () => {
      sizeFor = (q, edge) => (edge > FALLBACK_EDGE ? 600 * KB : q >= 0.76 ? 380 * KB : 320 * KB);
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76, 0.7, 0.64, 0.76, 0.7]);
      expect(edges()).toEqual([1600, 1600, 1600, 1600, 1280, 1280]);
      expect(prepared.width).toBe(1280);
      expect(prepared.height).toBe(960);
      expect(prepared.compressedBytes).toBe(320 * KB);
      expect(draws).toEqual([
        { width: 1600, height: 1200, smoothingEnabled: true, smoothingQuality: 'high' },
        { width: 1280, height: 960, smoothingEnabled: true, smoothingQuality: 'high' },
      ]);
    });

    it('does not render 1280 px when the photo is already at most 1280 px', async () => {
      sourceWidth = 1280;
      sourceHeight = 960;
      sizeFor = () => 500 * KB;
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76, 0.7, 0.64]);
      expect(draws).toHaveLength(1);
      expect(prepared.compressedBytes).toBe(500 * KB);
    });

    it('keeps the smallest result when nothing reaches 350 KB', async () => {
      sizeFor = (q, edge) => (edge > FALLBACK_EDGE ? 700 * KB + Math.round(q * 100 * KB) : 520 * KB + Math.round(q * 100 * KB));
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76, 0.7, 0.64, 0.76, 0.7, 0.64]);
      expect(prepared.width).toBe(1280);
      expect(prepared.height).toBe(960);
      expect(prepared.compressedBytes).toBe(520 * KB + Math.round(0.64 * 100 * KB));
    });

    it('keeps the smaller 1600 px result when the 1280 px results are larger', async () => {
      sizeFor = (_q, edge) => (edge > FALLBACK_EDGE ? 400 * KB : 450 * KB);
      const prepared = await preparePhotoForUpload(largeFile());
      expect(prepared.width).toBe(1600);
      expect(prepared.compressedBytes).toBe(400 * KB);
    });
  });

  describe('hard 5 MB upload limit', () => {
    it('uses the last-resort qualities 0.6 and 0.5 when the smallest result exceeds 5 MB', async () => {
      sizeFor = (q, edge) => (q >= 0.64 ? (edge > FALLBACK_EDGE ? 6.2 * MB : 6 * MB) : q >= 0.6 ? 5.5 * MB : 4.5 * MB);
      const prepared = await preparePhotoForUpload(largeFile());
      expect(qualities()).toEqual([0.82, 0.76, 0.7, 0.64, 0.76, 0.7, 0.64, 0.6, 0.5]);
      expect(encodes.at(-1)?.edge).toBe(1280);
      expect(prepared.compressedBytes).toBe(4.5 * MB);
      expect(prepared.width).toBe(1280);
    });

    it('rejects the photo when even quality 0.5 stays above 5 MB', async () => {
      sizeFor = () => 6 * MB;
      await expect(preparePhotoForUpload(largeFile())).rejects.toMatchObject({ code: 'compressed_too_large' });
      expect(qualities()).toEqual([0.82, 0.76, 0.7, 0.64, 0.76, 0.7, 0.64, 0.6, 0.5]);
      await expect(preparePhotoForUpload(smallFile())).rejects.toBeInstanceOf(PhotoPrepareFailure);
    });

    it('applies the last resort to small sources as well', async () => {
      sizeFor = (q) => (q >= 0.8 ? 6 * MB : 4 * MB);
      const prepared = await preparePhotoForUpload(smallFile());
      expect(qualities()).toEqual([0.92, 0.88, 0.84, 0.8, 0.6]);
      expect(prepared.compressedBytes).toBe(4 * MB);
    });
  });

  it('rejects an encoder that does not return WebP', async () => {
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
      callback(new Blob([new Uint8Array(10)], { type: 'image/png' }));
    };
    await expect(preparePhotoForUpload(largeFile())).rejects.toMatchObject({ code: 'encode_failed' });
  });
});
