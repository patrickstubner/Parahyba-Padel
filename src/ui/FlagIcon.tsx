import type { ReactNode } from 'react';
import type { Locale } from '../i18n.ts';

interface FlagIconProps {
  locale: Locale;
  /** Rendered width in CSS pixels; the height follows the 3:2 flag ratio. */
  width?: number;
}

const W = 24;
const H = 16;

/** Five-pointed star centered at (cx, cy). */
function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(' ');
}

function horizontalBands(colors: [string, string, string] | [string, string], weights?: number[]): ReactNode {
  const parts = weights ?? colors.map(() => 1);
  const total = parts.reduce((sum, part) => sum + part, 0);
  let y = 0;
  return colors.map((color, index) => {
    const height = (H * parts[index]!) / total;
    const rect = <rect key={color + index} x="0" y={y} width={W} height={height + 0.01} fill={color} />;
    y += height;
    return rect;
  });
}

function verticalBands(colors: [string, string, string]): ReactNode {
  return colors.map((color, index) => (
    <rect key={color + index} x={(W * index) / 3} y="0" width={W / 3 + 0.01} height={H} fill={color} />
  ));
}

/**
 * Union Jack drawn in its native 60x30 coordinates and scaled to the 3:2 canvas.
 * The red saltire is counterchanged with plain polygons, so no clipPath ids are needed.
 */
function UnitedKingdom(): ReactNode {
  return (
    <g transform="scale(0.4 0.53333)">
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#ffffff" strokeWidth="6" />
      <path
        d="M0,0 L30,15 L26,15 L0,2 Z M60,0 L34,15 L30,15 L56,0 Z M60,30 L30,15 L34,15 L60,28 Z M0,30 L26,15 L30,15 L4,30 Z"
        fill="#C8102E"
      />
      <path d="M30,0 V30 M0,15 H60" stroke="#ffffff" strokeWidth="10" />
      <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
    </g>
  );
}

const FLAGS: Record<Locale, () => ReactNode> = {
  'pt-BR': () => (
    <>
      <rect width={W} height={H} fill="#009C3B" />
      <polygon points="12,1.4 22.3,8 12,14.6 1.7,8" fill="#FFDF00" />
      <circle cx="12" cy="8" r="3.6" fill="#002776" />
      <path d="M8.55,7.1 A7.2,7.2 0 0 1 15.5,8.9" fill="none" stroke="#ffffff" strokeWidth="0.7" />
    </>
  ),
  de: () => horizontalBands(['#000000', '#DD0000', '#FFCE00']),
  en: () => <UnitedKingdom />,
  es: () => (
    <>
      {horizontalBands(['#AA151B', '#F1BF00', '#AA151B'], [1, 2, 1])}
      <rect x="5.2" y="6.1" width="2.6" height="3.2" rx="0.9" fill="#AD1519" />
      <rect x="5.2" y="6.1" width="2.6" height="1" fill="#FABD00" />
      <rect x="4.6" y="5.6" width="0.5" height="4.4" fill="#C8C8C8" />
      <rect x="7.9" y="5.6" width="0.5" height="4.4" fill="#C8C8C8" />
    </>
  ),
  fr: () => verticalBands(['#0055A4', '#FFFFFF', '#EF4135']),
  it: () => verticalBands(['#009246', '#FFFFFF', '#CE2B37']),
  nl: () => horizontalBands(['#AE1C28', '#FFFFFF', '#21468B']),
  pl: () => horizontalBands(['#FFFFFF', '#DC143C']),
  ru: () => horizontalBands(['#FFFFFF', '#0039A6', '#D52B1E']),
  sv: () => (
    <>
      <rect width={W} height={H} fill="#006AA7" />
      <rect x="7.5" y="0" width="3" height={H} fill="#FECC00" />
      <rect x="0" y="6.4" width={W} height="3.2" fill="#FECC00" />
    </>
  ),
  ht: () => (
    <>
      <rect width={W} height="8" fill="#00209F" />
      <rect y="8" width={W} height="8" fill="#D21034" />
      <rect x="8.6" y="5.2" width="6.8" height="5.6" fill="#FFFFFF" />
      <path d="M12,6 V9.4" stroke="#016A16" strokeWidth="0.6" />
      <path d="M10.4,6.4 Q12,5.4 13.6,6.4" fill="none" stroke="#016A16" strokeWidth="0.6" />
      <polygon points={starPoints(12, 6.1, 0.55, 0.24)} fill="#F1B517" />
      <rect x="10.2" y="9.3" width="3.6" height="0.7" fill="#016A16" />
    </>
  ),
};

/**
 * Self-contained inline SVG country flag for a UI locale.
 * Windows does not ship country-flag emoji glyphs, so emoji flags fall back to
 * letter pairs (DE, BR, GB) there; inline vectors render the same everywhere.
 * Rounded corners come from CSS, so rendering the same flag twice (header pill
 * and dropdown) never produces duplicate SVG ids.
 */
export function FlagIcon({ locale, width = 20 }: FlagIconProps) {
  const height = Math.round((width * 14) / 20);
  return (
    <svg
      className="pp-flag-icon"
      data-flag-icon={locale}
      viewBox={`0 0 ${W} ${H}`}
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      {FLAGS[locale]()}
      {/* Thin outline so white flag edges stay visible on the dark menu. */}
      <rect x="0.25" y="0.25" width={W - 0.5} height={H - 0.5} rx="1.75" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.5" />
    </svg>
  );
}
