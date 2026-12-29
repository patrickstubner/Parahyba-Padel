import { useEffect, useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { qrEncode } from '../lib/qrEncode.ts';
import { isSafeSponsorLogoUrl, sponsorHref, type PublicSponsor } from '../lib/sponsors.ts';

interface TvSponsorFooterProps {
  copy: CopyBundle;
  sponsors: readonly PublicSponsor[];
  /** Inline preview mode (not position:fixed) used inside SponsorManagePage. */
  preview?: boolean;
}

const TV_MAX_SLOTS = 4;
/** Rotation interval within the 15-20s specification. */
export const TV_SPONSOR_ROTATE_MS = 18_000;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function MiniQrSvg({ url, label }: { url: string; label: string }) {
  const matrix = useMemo(() => qrEncode(url), [url]);
  if (!matrix) return null;
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;
  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (matrix[row]?.[col]) {
        cells.push({ x: col + quiet, y: row + quiet });
      }
    }
  }
  return (
    <svg
      className="pp-tv-sponsor-qr"
      data-tv-sponsor-qr="1"
      viewBox={`0 0 ${total} ${total}`}
      width={44}
      height={44}
      role="img"
      aria-label={label}
    >
      <rect x={0} y={0} width={total} height={total} rx={2} fill="#FFFFFF" />
      {cells.map((cell, index) => (
        <rect key={index} x={cell.x} y={cell.y} width={1} height={1} fill="#051338" />
      ))}
    </svg>
  );
}

/**
 * Narrow fixed TV mode sponsor footer. Displays active logos side by side (up to 4) or rotates
 * every 18s when more sponsors are active (disabled under `prefers-reduced-motion`), with an
 * optional short slogan and a locally generated QR code for the sponsor link.
 */
export function TvSponsorFooter({ copy, sponsors, preview = false }: TvSponsorFooterProps) {
  const safeSponsors = sponsors.filter((item) => isSafeSponsorLogoUrl(item.url) && item.name.trim().length > 0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const shouldRotate = !reducedMotion && safeSponsors.length > 1;

  useEffect(() => {
    if (!shouldRotate) {
      return;
    }
    const id = window.setInterval(() => {
      setTick((current) => current + 1);
    }, TV_SPONSOR_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [shouldRotate]);

  if (safeSponsors.length === 0) {
    return null;
  }

  const activeTick = shouldRotate ? tick : 0;
  const pageCount = !reducedMotion && safeSponsors.length > TV_MAX_SLOTS ? Math.ceil(safeSponsors.length / TV_MAX_SLOTS) : 1;
  const page = activeTick % pageCount;
  const visible =
    pageCount > 1
      ? safeSponsors.slice(page * TV_MAX_SLOTS, page * TV_MAX_SLOTS + TV_MAX_SLOTS)
      : safeSponsors.slice(0, Math.max(TV_MAX_SLOTS, safeSponsors.length));

  const spotlight = visible[activeTick % visible.length] ?? visible[0]!;
  const qrHref = sponsorHref(spotlight.linkUrl);

  return (
    <footer
      className={preview ? 'pp-tv-sponsor-footer is-preview' : 'pp-tv-sponsor-footer'}
      data-tv-sponsor-footer="1"
      data-tv-sponsor-rotating={shouldRotate ? '1' : '0'}
      aria-label={copy.sponsorsHeading}
    >
      <span className="pp-tv-sponsor-kicker">{copy.sponsorsHeading}</span>
      <div className="pp-tv-sponsor-logos">
        {visible.map((sponsor) => (
          <div key={sponsor.id} className="pp-tv-sponsor-chip" data-tv-sponsor-item={sponsor.id}>
            <img className="pp-tv-sponsor-logo" src={sponsor.url} alt={sponsor.name} />
            <span className="pp-tv-sponsor-chip-name">{sponsor.name}</span>
          </div>
        ))}
      </div>
      {spotlight.tagline || qrHref ? (
        <div className="pp-tv-sponsor-spotlight">
          {spotlight.tagline ? (
            <span className="pp-tv-sponsor-slogan" data-tv-sponsor-slogan="1">
              {spotlight.tagline}
            </span>
          ) : null}
          {qrHref ? (
            <MiniQrSvg url={qrHref} label={copy.sponsorQrAria.replace('{name}', spotlight.name)} />
          ) : null}
        </div>
      ) : null}
    </footer>
  );
}
