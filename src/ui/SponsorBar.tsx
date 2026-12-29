import { useEffect, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { isSafeSponsorLogoUrl, sponsorHref, type PublicSponsor } from '../lib/sponsors.ts';

interface SponsorBarProps {
  copy: CopyBundle;
  sponsors: readonly PublicSponsor[];
  /** Compact variant used inside Setup/Management previews. */
  compact?: boolean;
}

const MAX_STATIC_SLOTS = 4;
const ROTATE_MS = 12_000;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Quiet, non-intrusive sponsor bar placed at the bottom of the spectator page in normal document flow.
 * Renders nothing when no sponsor is active. Respects `prefers-reduced-motion`.
 */
export function SponsorBar({ copy, sponsors, compact = false }: SponsorBarProps) {
  const safeSponsors = sponsors.filter((item) => isSafeSponsorLogoUrl(item.url) && item.name.trim().length > 0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [page, setPage] = useState(0);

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

  const shouldRotate = !reducedMotion && safeSponsors.length > MAX_STATIC_SLOTS;
  const pageCount = shouldRotate ? Math.ceil(safeSponsors.length / MAX_STATIC_SLOTS) : 1;

  useEffect(() => {
    if (!shouldRotate || pageCount <= 1) {
      return;
    }
    const id = window.setInterval(() => {
      setPage((current) => (current + 1) % pageCount);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [shouldRotate, pageCount]);

  if (safeSponsors.length === 0) {
    return null;
  }

  const safePage = shouldRotate && pageCount > 1 ? page % pageCount : 0;
  const visible = shouldRotate
    ? safeSponsors.slice(safePage * MAX_STATIC_SLOTS, safePage * MAX_STATIC_SLOTS + MAX_STATIC_SLOTS)
    : safeSponsors;

  return (
    <aside
      className={compact ? 'pp-sponsor-bar is-compact' : 'pp-card pp-sponsor-bar'}
      data-sponsor-bar="1"
      data-sponsor-rotating={shouldRotate ? '1' : '0'}
      aria-label={copy.sponsorsHeading}
    >
      <div className="pp-sponsor-bar-head">
        <span className="pp-sponsor-bar-heading">{copy.sponsorsHeading}</span>
        {shouldRotate && pageCount > 1 ? (
          <span className="pp-sponsor-bar-dots" aria-hidden="true">
            {Array.from({ length: pageCount }, (_, index) => (
              <span key={index} className={index === safePage ? 'pp-sponsor-dot is-active' : 'pp-sponsor-dot'} />
            ))}
          </span>
        ) : null}
      </div>
      <div className="pp-sponsor-bar-grid">
        {visible.map((sponsor) => {
          const href = sponsorHref(sponsor.linkUrl);
          const inner = (
            <>
              <div className="pp-sponsor-logo-wrap">
                <img
                  className="pp-sponsor-logo"
                  src={sponsor.url}
                  alt={sponsor.name}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div className="pp-sponsor-meta">
                <span className="pp-sponsor-name">{sponsor.name}</span>
                {sponsor.tagline ? <span className="pp-sponsor-tagline">{sponsor.tagline}</span> : null}
              </div>
            </>
          );
          if (href) {
            return (
              <a
                key={sponsor.id}
                className="pp-sponsor-item is-link"
                data-sponsor-item={sponsor.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={copy.sponsorVisitLink.replace('{name}', sponsor.name)}
              >
                {inner}
              </a>
            );
          }
          return (
            <div key={sponsor.id} className="pp-sponsor-item" data-sponsor-item={sponsor.id}>
              {inner}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
