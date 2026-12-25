import { describe, expect, it } from '@rstest/core';
import { detectImageMime, MAX_SCAN_FILE_BYTES, validateScanFile } from '../../src/lib/ocr/file.ts';

function fileFromBytes(bytes: number[], name: string, type: string, sizeOverride?: number): File {
  const data = new Uint8Array(bytes);
  const file = new File([data], name, { type });
  if (typeof sizeOverride === 'number') {
    Object.defineProperty(file, 'size', { value: sizeOverride });
  }
  return file;
}

describe('OCR image file validation', () => {
  it('accepts JPEG, PNG, GIF, and WebP signatures', async () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(await validateScanFile(fileFromBytes([0xff, 0xd8, 0xff, 0xe0, 0x00], 'shot.jpg', 'image/jpeg'))).toBeNull();
    expect(await validateScanFile(fileFromBytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'list.png', 'image/png'))).toBeNull();
    expect(await validateScanFile(fileFromBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 'list.gif', 'image/gif'))).toBeNull();
    expect(
      await validateScanFile(
        fileFromBytes([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 'list.webp', 'image/webp'),
      ),
    ).toBeNull();
  });

  it('rejects non-image files and mismatched payloads', async () => {
    expect(await validateScanFile(fileFromBytes([0x25, 0x50, 0x44, 0x46], 'notes.pdf', 'application/pdf'))).toBe('type');
    expect(await validateScanFile(fileFromBytes([0x00, 0x01, 0x02, 0x03], 'fake.png', 'image/png'))).toBe('type');
    expect(await validateScanFile(fileFromBytes([0x3c, 0x73, 0x76, 0x67], 'icon.svg', 'image/svg+xml'))).toBe('type');
  });

  it('rejects oversized images', async () => {
    const file = fileFromBytes([0xff, 0xd8, 0xff, 0xe0], 'huge.jpg', 'image/jpeg', MAX_SCAN_FILE_BYTES + 1);
    expect(await validateScanFile(file)).toBe('size');
  });
});
