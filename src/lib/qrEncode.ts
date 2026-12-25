/** Local QR encoder (Model 2, byte mode, ECC M, versions 1-20). No network calls. */

// QR Code (Model 2, byte mode, error correction M, versions 1..20), compact encoder for the prototype.
const QR_M_BLOCKS: number[][] = [
  // [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
  [30, 1, 50, 4, 51],
  [22, 6, 36, 2, 37],
  [22, 8, 37, 1, 38],
  [24, 4, 40, 5, 41],
  [24, 5, 41, 5, 42],
  [28, 7, 45, 3, 46],
  [28, 10, 46, 1, 47],
  [28, 9, 43, 4, 44],
  [26, 3, 44, 11, 45],
  [24, 3, 41, 13, 42],
];
const QR_ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]];


function at(list: number[], index: number): number {
  return list[index] ?? 0;
}

function atRow(list: boolean[][], index: number): boolean[] {
  return list[index] ?? [];
}

function atCell(row: boolean[] | undefined, index: number): boolean {
  return row?.[index] ?? false;
}

function qrUtf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}

function qrMul(a: number, b: number): number {
  let r = 0;
  let x = a;
  let y = b;
  while (y > 0) {
    if (y & 1) r ^= x;
    y >>= 1;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  return r;
}

function qrRsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = qrMul(at(result, j), root);
      if (j + 1 < degree) result[j] = at(result, j) ^ at(result, j + 1);
    }
    root = qrMul(root, 2);
  }
  return result;
}

function qrRsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    for (let i = 0; i < divisor.length; i++) result[i] = at(result, i) ^ qrMul(at(divisor, i), factor);
  }
  return result;
}

export function qrEncode(text: string): boolean[][] | null {
  const bytes = qrUtf8(text);
  let version = 0;
  for (let v = 1; v <= 20; v++) {
    const b = QR_M_BLOCKS[v - 1] ?? [0, 0, 0, 0, 0];
    const dataCw = at(b, 1) * at(b, 2) + at(b, 3) * at(b, 4);
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= dataCw * 8) {
      version = v;
      break;
    }
  }
  if (!version) return null;
  const blk = QR_M_BLOCKS[version - 1] ?? [0, 0, 0, 0, 0];
  const dataCw = at(blk, 1) * at(blk, 2) + at(blk, 3) * at(blk, 4);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(4, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const cap = dataCw * 8;
  pushBits(0, Math.min(4, cap - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | at(bits, i + j);
    data.push(v);
  }
  for (let pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad);

  const divisor = qrRsDivisor(at(blk, 0));
  const blocks: number[][] = [];
  const ecs: number[][] = [];
  let off = 0;
  for (let g = 0; g < 2; g++) {
    const n = g === 0 ? at(blk, 1) : at(blk, 3);
    const len = g === 0 ? at(blk, 2) : at(blk, 4);
    for (let k = 0; k < n; k++) {
      const d = data.slice(off, off + len);
      off += len;
      blocks.push(d);
      ecs.push(qrRsRemainder(d, divisor));
    }
  }
  const all: number[] = [];
  const maxLen = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) all.push(at(b, i));
  for (let i = 0; i < at(blk, 0); i++) for (const e of ecs) all.push(at(e, i));

  const size = 17 + 4 * version;
  const mod: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const setF = (x: number, y: number, dark: boolean) => {
    atRow(mod, y)[x] = dark;
    atRow(fn, y)[x] = true;
  };
  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setF(x, y, d !== 2 && d !== 4);
      }
    }
  };
  const drawAlign = (cx: number, cy: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  };
  const drawFormat = (mask: number) => {
    const data = (0 << 3) | mask; // ECC M = 0b00
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const fbits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((fbits >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
    setF(8, 7, bit(6));
    setF(8, 8, bit(7));
    setF(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
    setF(8, size - 8, true);
  };
  // function patterns
  for (let i = 0; i < size; i++) {
    setF(6, i, i % 2 === 0);
    setF(i, 6, i % 2 === 0);
  }
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);
  const align = QR_ALIGN[version - 1] ?? [];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const last = align.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      drawAlign(at(align, i), at(align, j));
    }
  }
  drawFormat(0);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vbits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = ((vbits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const c = Math.floor(i / 3);
      setF(a, c, b);
      setF(c, a, b);
    }
  }
  // data placement
  let bi = 0;
  const totalBits = all.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!atCell(fn[y], x) && bi < totalBits) {
          atRow(mod, y)[x] = ((at(all, bi >> 3) >> (7 - (bi & 7))) & 1) === 1;
          bi++;
        }
      }
    }
  }
  const maskFn = (m: number, x: number, y: number): boolean => {
    switch (m) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };
  const applyMask = (m: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!atCell(fn[y], x) && maskFn(m, x, y)) atRow(mod, y)[x] = !atCell(mod[y], x);
  };
  const penalty = (): number => {
    let p = 0;
    const lines: boolean[][] = [];
    for (let y = 0; y < size; y++) lines.push(atRow(mod, y).slice());
    for (let x = 0; x < size; x++) lines.push(mod.map((row) => atCell(row, x)));
    for (const line of lines) {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && atCell(line, i) === atCell(line, i - 1)) run++;
        else {
          if (run >= 5) p += 3 + (run - 5);
          run = 1;
        }
      }
      const s = line.map((b) => (b ? "1" : "0")).join("");
      let idx = s.indexOf("10111010000");
      while (idx !== -1) {
        p += 40;
        idx = s.indexOf("10111010000", idx + 1);
      }
      idx = s.indexOf("00001011101");
      while (idx !== -1) {
        p += 40;
        idx = s.indexOf("00001011101", idx + 1);
      }
    }
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = atCell(mod[y], x);
        if (c === atCell(mod[y], x + 1) && c === atCell(mod[y + 1], x) && c === atCell(mod[y + 1], x + 1)) p += 3;
      }
    }
    let dark = 0;
    for (const row of mod) for (const c of row) if (c) dark++;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    p += k * 10;
    return p;
  };
  let best = 0;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m);
    drawFormat(m);
    const s = penalty();
    if (s < bestScore) {
      bestScore = s;
      best = m;
    }
    applyMask(m);
  }
  applyMask(best);
  drawFormat(best);
  return mod;
}

