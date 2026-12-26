import { describe, expect, it } from '@rstest/core';
import { readExifFromBuffer, readPhotoExif } from './exif.ts';

type ByteOrder = 'II' | 'MM';

interface ExifSpec {
  order?: ByteOrder;
  make?: string;
  model?: string;
  dateTime?: string;
  dateOriginal?: string;
  gps?: { latRef?: string; lat?: [number, number, number]; lngRef?: string; lng?: [number, number, number] };
}

/** Builds a minimal little/big-endian TIFF block with IFD0, an Exif IFD and a GPS IFD. */
function buildTiff(spec: ExifSpec): Uint8Array {
  const le = (spec.order ?? 'II') === 'II';
  const chunks: number[] = [];
  const push16 = (v: number) => (le ? chunks.push(v & 0xff, (v >> 8) & 0xff) : chunks.push((v >> 8) & 0xff, v & 0xff));
  const push32 = (v: number) =>
    le
      ? chunks.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff)
      : chunks.push((v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
  // Layout: header (8) | IFD0 | Exif IFD | GPS IFD | data area
  const ifd0Entries: { tag: number; type: number; count: number; value: number | Uint8Array }[] = [];
  const exifEntries: typeof ifd0Entries = [];
  const gpsEntries: typeof ifd0Entries = [];
  const ascii = (s: string) => new TextEncoder().encode(s + '\0');
  const rationals = (vals: number[][]) => {
    const out = new Uint8Array(vals.length * 8);
    const dv = new DataView(out.buffer);
    vals.forEach(([n, d], i) => {
      dv.setUint32(i * 8, n ?? 0, le);
      dv.setUint32(i * 8 + 4, d ?? 1, le);
    });
    return out;
  };
  if (spec.make) ifd0Entries.push({ tag: 0x010f, type: 2, count: spec.make.length + 1, value: ascii(spec.make) });
  if (spec.model) ifd0Entries.push({ tag: 0x0110, type: 2, count: spec.model.length + 1, value: ascii(spec.model) });
  if (spec.dateTime) ifd0Entries.push({ tag: 0x0132, type: 2, count: spec.dateTime.length + 1, value: ascii(spec.dateTime) });
  if (spec.dateOriginal) exifEntries.push({ tag: 0x9003, type: 2, count: spec.dateOriginal.length + 1, value: ascii(spec.dateOriginal) });
  const dms = (v: [number, number, number]) => [[v[0], 1], [v[1], 1], [Math.round(v[2] * 100), 100]];
  if (spec.gps) {
    if (spec.gps.latRef) gpsEntries.push({ tag: 0x0001, type: 2, count: 2, value: ascii(spec.gps.latRef) });
    if (spec.gps.lat) gpsEntries.push({ tag: 0x0002, type: 5, count: 3, value: rationals(dms(spec.gps.lat)) });
    if (spec.gps.lngRef) gpsEntries.push({ tag: 0x0003, type: 2, count: 2, value: ascii(spec.gps.lngRef) });
    if (spec.gps.lng) gpsEntries.push({ tag: 0x0004, type: 5, count: 3, value: rationals(dms(spec.gps.lng)) });
  }
  const hasExif = exifEntries.length > 0;
  const hasGps = gpsEntries.length > 0;
  if (hasExif) ifd0Entries.push({ tag: 0x8769, type: 4, count: 1, value: 0 });
  if (hasGps) ifd0Entries.push({ tag: 0x8825, type: 4, count: 1, value: 0 });
  const ifdSize = (n: number) => 2 + n * 12 + 4;
  const ifd0Off = 8;
  const exifOff = ifd0Off + ifdSize(ifd0Entries.length);
  const gpsOff = exifOff + (hasExif ? ifdSize(exifEntries.length) : 0);
  const dataOff = gpsOff + (hasGps ? ifdSize(gpsEntries.length) : 0);
  const data: number[] = [];
  const writeIfd = (entries: typeof ifd0Entries) => {
    push16(entries.length);
    for (const e of entries) {
      push16(e.tag);
      push16(e.type);
      push32(e.count);
      if (e.tag === 0x8769) {
        push32(exifOff);
      } else if (e.tag === 0x8825) {
        push32(gpsOff);
      } else if (typeof e.value === 'number') {
        push32(e.value);
      } else if (e.value.length <= 4) {
        for (let i = 0; i < 4; i += 1) chunks.push(e.value[i] ?? 0);
      } else {
        push32(dataOff + data.length);
        for (const b of e.value) data.push(b);
        if (e.value.length & 1) data.push(0);
      }
    }
    push32(0);
  };
  if (le) chunks.push(0x49, 0x49);
  else chunks.push(0x4d, 0x4d);
  push16(42);
  push32(ifd0Off);
  writeIfd(ifd0Entries);
  if (hasExif) writeIfd(exifEntries);
  if (hasGps) writeIfd(gpsEntries);
  return new Uint8Array([...chunks, ...data]);
}

function jpegWithExif(tiff: Uint8Array): ArrayBuffer {
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const size = payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, size >> 8, size & 0xff, ...payload, 0xff, 0xd9]).buffer;
}

function pngWithExif(tiff: Uint8Array): ArrayBuffer {
  const len = tiff.length;
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    (len >>> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff,
    0x65, 0x58, 0x49, 0x66, ...tiff, 0, 0, 0, 0,
    0, 0, 0, 0, 0x49, 0x44, 0x41, 0x54, 0, 0, 0, 0,
  ]).buffer;
}

function webpWithExif(tiff: Uint8Array): ArrayBuffer {
  const size = tiff.length;
  const padded = size & 1 ? [...tiff, 0] : [...tiff];
  const riffSize = 4 + 8 + padded.length;
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, riffSize & 0xff, (riffSize >> 8) & 0xff, 0, 0, 0x57, 0x45, 0x42, 0x50,
    0x45, 0x58, 0x49, 0x46, size & 0xff, (size >> 8) & 0xff, 0, 0, ...padded,
  ]).buffer;
}

const EMPTY = { takenAt: null, cameraModel: null, gpsLat: null, gpsLng: null };

describe('EXIF reader', () => {
  it('reads DateTimeOriginal, camera make/model and GPS from a little-endian JPEG', () => {
    const tiff = buildTiff({
      make: 'Apple',
      model: 'iPhone 15',
      dateTime: '2026:12:20 10:00:00',
      dateOriginal: '2026:12:19 18:30:05',
      gps: { latRef: 'S', lat: [7, 6, 54], lngRef: 'W', lng: [34, 52, 48] },
    });
    const exif = readExifFromBuffer(jpegWithExif(tiff));
    expect(exif.takenAt).toBe('2026-12-19T18:30:05');
    expect(exif.cameraModel).toBe('Apple iPhone 15');
    expect(exif.gpsLat).toBeCloseTo(-7.115, 4);
    expect(exif.gpsLng).toBeCloseTo(-34.88, 4);
  });

  it('reads big-endian (MM) TIFF data with northern and eastern hemispheres', () => {
    const tiff = buildTiff({
      order: 'MM',
      model: 'Canon EOS R6',
      dateOriginal: '2026:11:02 09:15:00',
      gps: { latRef: 'N', lat: [47, 22, 30], lngRef: 'E', lng: [8, 32, 24] },
    });
    const exif = readExifFromBuffer(jpegWithExif(tiff));
    expect(exif.takenAt).toBe('2026-11-02T09:15:00');
    expect(exif.cameraModel).toBe('Canon EOS R6');
    expect(exif.gpsLat).toBeCloseTo(47.375, 4);
    expect(exif.gpsLng).toBeCloseTo(8.54, 4);
  });

  it('handles all hemisphere combinations', () => {
    const combos: [string, string, number, number][] = [
      ['N', 'E', 1, 1],
      ['N', 'W', 1, -1],
      ['S', 'E', -1, 1],
      ['S', 'W', -1, -1],
    ];
    for (const [latRef, lngRef, latSign, lngSign] of combos) {
      const exif = readExifFromBuffer(
        jpegWithExif(buildTiff({ gps: { latRef, lat: [10, 30, 0], lngRef, lng: [20, 15, 0] } })),
      );
      expect(exif.gpsLat).toBeCloseTo(latSign * 10.5, 5);
      expect(exif.gpsLng).toBeCloseTo(lngSign * 20.25, 5);
    }
  });

  it('does not duplicate the make when the model already starts with it', () => {
    const exif = readExifFromBuffer(jpegWithExif(buildTiff({ make: 'samsung', model: 'samsung SM-S911B' })));
    expect(exif.cameraModel).toBe('samsung SM-S911B');
  });

  it('falls back to IFD0 DateTime when DateTimeOriginal is missing', () => {
    const exif = readExifFromBuffer(jpegWithExif(buildTiff({ dateTime: '2026:10:01 07:08:09' })));
    expect(exif.takenAt).toBe('2026-10-01T07:08:09');
  });

  it('reads EXIF from PNG eXIf chunks and WebP EXIF chunks', () => {
    const tiff = buildTiff({ model: 'Pixel 9', dateOriginal: '2026:12:01 12:00:00', gps: { latRef: 'S', lat: [7, 7, 0], lngRef: 'W', lng: [34, 50, 0] } });
    for (const buffer of [pngWithExif(tiff), webpWithExif(tiff), tiff.buffer as ArrayBuffer]) {
      const exif = readExifFromBuffer(buffer);
      expect(exif.takenAt).toBe('2026-12-01T12:00:00');
      expect(exif.cameraModel).toBe('Pixel 9');
      expect(exif.gpsLat).toBeCloseTo(-7.116667, 4);
      expect(exif.gpsLng).toBeCloseTo(-34.833333, 4);
    }
  });

  it('ignores GPS without a valid hemisphere reference, zero coordinates, or out-of-range values', () => {
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ gps: { lat: [7, 6, 0], lng: [34, 52, 0] } }))).gpsLat).toBeNull();
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ gps: { latRef: 'X', lat: [7, 6, 0], lngRef: 'W', lng: [34, 52, 0] } }))).gpsLat).toBeNull();
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ gps: { latRef: 'N', lat: [0, 0, 0], lngRef: 'E', lng: [0, 0, 0] } }))).gpsLat).toBeNull();
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ gps: { latRef: 'N', lat: [95, 0, 0], lngRef: 'E', lng: [10, 0, 0] } }))).gpsLat).toBeNull();
  });

  it('rejects invalid or zeroed EXIF dates', () => {
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ dateOriginal: '0000:00:00 00:00:00' }))).takenAt).toBeNull();
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ dateOriginal: 'yesterday' }))).takenAt).toBeNull();
    expect(readExifFromBuffer(jpegWithExif(buildTiff({ dateOriginal: '2026:13:01 10:00:00' }))).takenAt).toBeNull();
  });

  it('returns empty fields for files without EXIF, empty buffers, and malformed data', async () => {
    expect(readExifFromBuffer(new ArrayBuffer(0))).toEqual(EMPTY);
    expect(readExifFromBuffer(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toEqual(EMPTY);
    expect(readExifFromBuffer(new TextEncoder().encode('not an image at all').buffer as ArrayBuffer)).toEqual(EMPTY);
    const truncated = new Uint8Array(jpegWithExif(buildTiff({ model: 'X100', dateOriginal: '2026:12:19 18:30:05' }))).slice(0, 14);
    expect(() => readExifFromBuffer(truncated.buffer as ArrayBuffer)).not.toThrow();
    const garbage = jpegWithExif(new Uint8Array([0x49, 0x49, 42, 0, 0xff, 0xff, 0xff, 0x7f, 1, 2, 3]));
    expect(readExifFromBuffer(garbage)).toEqual(EMPTY);
    await expect(readPhotoExif(new Blob([new Uint8Array([1, 2, 3])]))).resolves.toEqual(EMPTY);
  });

  it('reads EXIF through the Blob API', async () => {
    const blob = new Blob([jpegWithExif(buildTiff({ model: 'BlobCam', dateOriginal: '2026:12:25 20:00:00' }))]);
    const exif = await readPhotoExif(blob);
    expect(exif.takenAt).toBe('2026-12-25T20:00:00');
    expect(exif.cameraModel).toBe('BlobCam');
  });
});
