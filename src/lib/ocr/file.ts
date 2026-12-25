export const MAX_SCAN_FILE_BYTES = 10 * 1024 * 1024;

export type ScanFileError = 'type' | 'size';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

function isWebp(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

export function detectImageMime(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg';
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return 'image/png';
  }
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) {
    return 'image/gif';
  }
  if (isWebp(bytes)) {
    return 'image/webp';
  }
  return null;
}

export async function validateScanFile(file: File): Promise<ScanFileError | null> {
  if (!(file instanceof File) || file.size <= 0) {
    return 'type';
  }
  if (file.size > MAX_SCAN_FILE_BYTES) {
    return 'size';
  }
  const mime = file.type.trim().toLowerCase();
  if (mime && !mime.startsWith('image/')) {
    return 'type';
  }
  if (mime && mime.startsWith('image/') && !ALLOWED_MIME.has(mime) && mime !== 'image/jpg') {
    return 'type';
  }
  try {
    const buffer = await file.slice(0, 16).arrayBuffer();
    const detected = detectImageMime(new Uint8Array(buffer));
    if (!detected) {
      return 'type';
    }
    return null;
  } catch {
    return 'type';
  }
}
