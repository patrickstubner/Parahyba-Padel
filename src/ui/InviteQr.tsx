import { qrEncode } from '../lib/qrEncode.ts';

interface InviteQrProps {
  value: string;
  label: string;
}

export function InviteQr({ value, label }: InviteQrProps) {
  const matrix = qrEncode(value);
  if (!matrix) {
    return null;
  }
  const n = matrix.length;
  const quiet = 4;
  const dim = n + quiet * 2;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (matrix[y]?.[x]) {
        d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
      }
    }
  }
  return (
    <svg
      role="img"
      data-invite-qr="1"
      aria-label={label}
      viewBox={`0 0 ${dim} ${dim}`}
      width={176}
      height={176}
      shapeRendering="crispEdges"
      style={{ background: '#FFFFFF', borderRadius: 8, flexShrink: 0 }}
    >
      <rect width={dim} height={dim} fill="#FFFFFF" />
      <path d={d} fill="#051338" />
    </svg>
  );
}
