/**
 * Minimal pure-TypeScript EXIF reader for JPEG (APP1), TIFF, PNG (eXIf chunk) and WebP (EXIF chunk).
 * Runs in the browser BEFORE canvas compression strips metadata. No dependencies.
 * Never throws: files without readable EXIF return null fields.
 */

export interface PhotoExif {
  /** Capture time as "YYYY-MM-DDTHH:MM:SS" (EXIF has no timezone), or null. */
  takenAt: string | null;
  cameraModel: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
}

const EMPTY: PhotoExif = { takenAt: null, cameraModel: null, gpsLat: null, gpsLng: null };
const MAX_SCAN_BYTES = 512 * 1024;

interface Entry {
  type: number;
  count: number;
  data: number;
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function findTiffStart(dv: DataView): number {
  const len = dv.byteLength;
  if (len < 8) return -1;
  const bom = dv.getUint16(0);
  if ((bom === 0x4949 && dv.getUint16(2, true) === 42) || (bom === 0x4d4d && dv.getUint16(2, false) === 42)) {
    return 0;
  }
  if (bom === 0xffd8) {
    let off = 2;
    while (off + 4 <= len) {
      if (dv.getUint8(off) !== 0xff) return -1;
      let marker = dv.getUint8(off + 1);
      while (marker === 0xff && off + 2 < len) {
        off += 1;
        marker = dv.getUint8(off + 1);
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        off += 2;
        continue;
      }
      if (marker === 0xda || marker === 0xd9) return -1;
      const size = dv.getUint16(off + 2);
      if (size < 2) return -1;
      if (marker === 0xe1 && off + 10 <= len && dv.getUint32(off + 4) === 0x45786966 && dv.getUint16(off + 8) === 0) {
        return off + 10;
      }
      off += 2 + size;
    }
    return -1;
  }
  // PNG signature
  if (len > 16 && dv.getUint32(0) === 0x89504e47 && dv.getUint32(4) === 0x0d0a1a0a) {
    let off = 8;
    while (off + 12 <= len) {
      const size = dv.getUint32(off);
      const type = dv.getUint32(off + 4);
      if (type === 0x65584966) return off + 8; // "eXIf"
      if (type === 0x49444154) return -1; // "IDAT"
      off += 12 + size;
    }
    return -1;
  }
  // WebP: RIFF....WEBP
  if (len > 20 && dv.getUint32(0) === 0x52494646 && dv.getUint32(8) === 0x57454250) {
    let off = 12;
    while (off + 8 <= len) {
      const type = dv.getUint32(off);
      const size = dv.getUint32(off + 4, true);
      if (type === 0x45584946) {
        // Some writers prefix "Exif\0\0"
        const start = off + 8;
        if (start + 6 <= len && dv.getUint32(start) === 0x45786966) return start + 6;
        return start;
      }
      off += 8 + size + (size & 1);
    }
  }
  return -1;
}

function parseExifDate(raw: string | null): string | null {
  if (!raw) return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(raw.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  if (y === '0000' || mo === '00' || d === '00') return null;
  if (Number(mo) > 12 || Number(d) > 31 || Number(h) > 23 || Number(mi) > 59 || Number(s ?? '0') > 60) return null;
  return `${y}-${mo}-${d}T${h}:${mi}:${s ?? '00'}`;
}

function stripControlChars(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code < 0x20 || code === 0x7f ? '' : ch;
  }
  return out;
}

function cleanText(value: string | null, max = 120): string | null {
  if (!value) return null;
  const cleaned = stripControlChars(value).trim().slice(0, max);
  return cleaned ? cleaned : null;
}

export function readExifFromBuffer(buffer: ArrayBuffer): PhotoExif {
  const out: PhotoExif = { ...EMPTY };
  try {
    const dv = new DataView(buffer);
    const len = dv.byteLength;
    const tiff = findTiffStart(dv);
    if (tiff < 0 || tiff + 8 > len) return out;
    const bo = dv.getUint16(tiff);
    const le = bo === 0x4949;
    if ((!le && bo !== 0x4d4d) || dv.getUint16(tiff + 2, le) !== 42) return out;
    const u16 = (o: number) => (o >= 0 && o + 2 <= len ? dv.getUint16(o, le) : 0);
    const u32 = (o: number) => (o >= 0 && o + 4 <= len ? dv.getUint32(o, le) : 0);

    const readIfd = (ifdOff: number): Record<number, Entry> => {
      const res: Record<number, Entry> = {};
      const base = tiff + ifdOff;
      if (ifdOff <= 0 || base + 2 > len) return res;
      const n = Math.min(u16(base), 512);
      for (let i = 0; i < n; i += 1) {
        const e = base + 2 + i * 12;
        if (e + 12 > len) break;
        const tag = u16(e);
        const type = u16(e + 2);
        const count = u32(e + 4);
        const bytes = (TYPE_SIZE[type] ?? 1) * count;
        if (bytes > len) continue;
        res[tag] = { type, count, data: bytes <= 4 ? e + 8 : tiff + u32(e + 8) };
      }
      return res;
    };
    const ascii = (en?: Entry): string | null => {
      if (!en || en.type !== 2 || en.data < 0) return null;
      let s = '';
      for (let i = 0; i < Math.min(en.count, 256) && en.data + i < len; i += 1) {
        const c = dv.getUint8(en.data + i);
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return cleanText(s);
    };
    const rationals = (en?: Entry): number[] => {
      const r: number[] = [];
      if (!en || en.type !== 5) return r;
      for (let i = 0; i < Math.min(en.count, 3); i += 1) {
        const o = en.data + i * 8;
        if (o + 8 > len) break;
        const den = u32(o + 4);
        r.push(den ? u32(o) / den : 0);
      }
      return r;
    };

    const ifd0 = readIfd(u32(tiff + 4));
    let exifDate: string | null = null;
    if (ifd0[0x8769]) {
      const exifIfd = readIfd(u32(ifd0[0x8769].data));
      exifDate = parseExifDate(ascii(exifIfd[0x9003])) ?? parseExifDate(ascii(exifIfd[0x9004]));
    }
    out.takenAt = exifDate ?? parseExifDate(ascii(ifd0[0x0132]));

    const make = ascii(ifd0[0x010f]);
    const model = ascii(ifd0[0x0110]);
    if (model && make && model.toLowerCase().startsWith(make.toLowerCase())) out.cameraModel = model;
    else if (make || model) out.cameraModel = cleanText([make, model].filter(Boolean).join(' '));

    if (ifd0[0x8825]) {
      const gps = readIfd(u32(ifd0[0x8825].data));
      const dms = (vals: number[]) => (vals.length >= 1 ? (vals[0] ?? 0) + (vals[1] ?? 0) / 60 + (vals[2] ?? 0) / 3600 : null);
      const latRef = (ascii(gps[0x0001]) ?? '').toUpperCase();
      const lngRef = (ascii(gps[0x0003]) ?? '').toUpperCase();
      let lat = dms(rationals(gps[0x0002]));
      let lng = dms(rationals(gps[0x0004]));
      if (
        lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) &&
        !(lat === 0 && lng === 0) && lat <= 90 && lng <= 180 &&
        (latRef === 'N' || latRef === 'S') && (lngRef === 'E' || lngRef === 'W')
      ) {
        if (latRef === 'S') lat = -lat;
        if (lngRef === 'W') lng = -lng;
        out.gpsLat = Math.round(lat * 1e6) / 1e6;
        out.gpsLng = Math.round(lng * 1e6) / 1e6;
      }
    }
  } catch {
    return { ...EMPTY };
  }
  return out;
}

export async function readPhotoExif(file: Blob): Promise<PhotoExif> {
  try {
    const slice = file.size > MAX_SCAN_BYTES ? file.slice(0, MAX_SCAN_BYTES) : file;
    return readExifFromBuffer(await slice.arrayBuffer());
  } catch {
    return { ...EMPTY };
  }
}
