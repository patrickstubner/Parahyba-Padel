import { Fragment, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { inviteUrl } from '../lib/inviteToken.ts';
import type { InviteSecrets, OrganizerRecord } from '../lib/organizerApi.ts';
import { InviteQr } from './InviteQr.tsx';

interface InvitePanelProps {
  copy: CopyBundle;
  title: string;
  slug: string;
  organizers: OrganizerRecord[];
  secrets: Record<string, InviteSecrets>;
  apiUnavailable: boolean;
  inviteName: string;
  inviteNote: string;
  inviteCardId: string;
  canManage?: boolean;
  onName: (value: string) => void;
  onNote: (value: string) => void;
  onCreate: () => void;
  onToggleCard: (id: string) => void;
  onRevoke: (id: string) => void;
  onReplace: (id: string) => void;
  onCopy: (link: string) => void;
}

function statusColor(status: OrganizerRecord['status']): string {
  if (status === 'active') return '#D8F028';
  if (status === 'revoked') return '#FDA4AF';
  if (status === 'expired') return '#FF9B1A';
  return '#9CC4FF';
}

function statusLabel(copy: CopyBundle, status: OrganizerRecord['status']): string {
  if (status === 'open') return copy.inviteStatusOpen;
  if (status === 'active') return copy.inviteStatusActive;
  if (status === 'revoked') return copy.inviteStatusRevoked;
  return copy.inviteStatusExpired;
}

function shareText(copy: CopyBundle, name: string, title: string, link: string): string {
  return copy.inviteShareBody.replace('{name}', name).replace('{title}', title).replace('{link}', link);
}

export function InvitePanel({
  copy,
  title,
  slug,
  organizers,
  secrets,
  apiUnavailable,
  inviteName,
  inviteNote,
  inviteCardId,
  canManage = true,
  onName,
  onNote,
  onCreate,
  onToggleCard,
  onRevoke,
  onReplace,
  onCopy,
}: InvitePanelProps) {
  const inputStyle: CSSProperties = {
    flex: 1,
    minWidth: 160,
    padding: '10px 12px',
    borderRadius: 10,
    border: '1.5px solid rgba(247, 136, 18, 0.6)',
    background: '#071947',
    color: '#FFFFFF',
    fontSize: 14,
  };
  const smallBtn = (color: string): CSSProperties => ({
    padding: '4px 10px',
    fontSize: 12,
    borderRadius: 999,
    border: `1.5px solid ${color}`,
    color,
    background: 'transparent',
    cursor: 'pointer',
  });
  const coCount = organizers.filter((row) => row.role === 'co_organizer').length;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCreate();
    }
  }

  return (
    <div className="pp-card" data-invite-panel="1" style={{ maxWidth: '100%', overflowX: 'hidden' }}>
      <div style={{ fontSize: 16, fontWeight: 900, fontStyle: 'italic', color: '#FF9B1A', marginBottom: 6 }}>{copy.invitePanelTitle}</div>
      {apiUnavailable ? (
        <div
          data-invite-api-fallback="1"
          style={{
            fontSize: 12,
            color: '#FFFFFF',
            lineHeight: 1.45,
            background: 'rgba(156, 196, 255, 0.12)',
            border: '1px solid rgba(156, 196, 255, 0.5)',
            borderRadius: 10,
            padding: '7px 10px',
            marginBottom: 10,
          }}
        >
          {copy.inviteApiUnavailable}
        </div>
      ) : null}
      <div style={{ fontSize: 12, color: '#C9D8F5', lineHeight: 1.45, marginBottom: 10 }}>{copy.inviteHowTo}</div>
      {canManage ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <input
            type="text"
            value={inviteName}
            onChange={(event) => onName(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={copy.inviteNamePlaceholder}
            aria-label={copy.inviteNameAria}
            style={inputStyle}
          />
          <input
            type="text"
            value={inviteNote}
            onChange={(event) => onNote(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={copy.inviteNotePlaceholder}
            aria-label={copy.inviteNoteAria}
            style={inputStyle}
          />
          <button type="button" className="pp-btn" data-invite-create="1" onClick={onCreate}>
            {copy.inviteCreate}
          </button>
        </div>
      ) : null}
      <div style={{ fontSize: 12, fontWeight: 800, color: '#FF9B1A', marginBottom: 6 }}>
        {copy.inviteOrganizersHeading} ({coCount} {copy.inviteOrganizersExtra})
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        {organizers.map((row) => {
          const cardOpen = inviteCardId === row.id && row.status === 'open' && Boolean(secrets[row.id]);
          return (
            <div
              key={row.id}
              data-invite-row={row.id}
              data-invite-status={row.status}
              style={{ background: '#0A1F56', border: '1px solid rgba(247, 136, 18, 0.45)', borderRadius: 10, padding: '8px 10px', fontSize: 13, maxWidth: '100%', overflowX: 'hidden' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'grid', gap: 2 }}>
                  <span style={{ fontWeight: 800 }}>{row.name}</span>
                  <span style={{ fontSize: 11, color: '#C9D8F5', wordBreak: 'break-all' }}>
                    {(row.role === 'owner' ? copy.inviteMainRole : copy.inviteCoRole) + (row.note ? ` · ${row.note}` : '')}
                  </span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: statusColor(row.status),
                      border: `1px solid ${statusColor(row.status)}`,
                      borderRadius: 999,
                      padding: '2px 8px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {statusLabel(copy, row.status)}
                  </span>
                  {canManage && row.role !== 'owner' && row.status === 'open' ? (
                    <>
                      <button type="button" data-invite-share={row.id} onClick={() => onToggleCard(row.id)} style={smallBtn('#D8F028')}>
                        {copy.inviteQrShare}
                      </button>
                      <button type="button" data-invite-revoke={row.id} onClick={() => onRevoke(row.id)} style={smallBtn('#FDA4AF')}>
                        {copy.inviteRevoke}
                      </button>
                    </>
                  ) : null}
                  {canManage && row.role !== 'owner' && row.status === 'active' ? (
                    <>
                      <button type="button" data-invite-new={row.id} onClick={() => onReplace(row.id)} style={smallBtn('#D8F028')}>
                        {copy.inviteNewLink}
                      </button>
                      <button type="button" data-invite-revoke={row.id} onClick={() => onRevoke(row.id)} style={smallBtn('#FDA4AF')}>
                        {copy.inviteRevoke}
                      </button>
                    </>
                  ) : null}
                  {canManage && row.role !== 'owner' && (row.status === 'revoked' || row.status === 'expired') ? (
                    <button type="button" data-invite-new={row.id} onClick={() => onReplace(row.id)} style={smallBtn('#D8F028')}>
                      {copy.inviteNewLink}
                    </button>
                  ) : null}
                </span>
              </div>
              {cardOpen ? (
                <InviteShareCard copy={copy} title={title} slug={slug} organizer={row} secrets={secrets[row.id]!} onClose={() => onToggleCard(row.id)} onCopy={onCopy} />
              ) : null}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11, color: '#C9D8F5', marginTop: 8, lineHeight: 1.45 }}>{copy.inviteNewLinkHint}</div>
    </div>
  );
}

function InviteShareCard({
  copy,
  title,
  slug,
  organizer,
  secrets,
  onClose,
  onCopy,
}: {
  copy: CopyBundle;
  title: string;
  slug: string;
  organizer: OrganizerRecord;
  secrets: InviteSecrets;
  onClose: () => void;
  onCopy: (link: string) => void;
}) {
  const link = inviteUrl(slug, secrets.linkToken);
  const qrLink = inviteUrl(slug, secrets.qrToken);
  const share = shareText(copy, organizer.name, title, link);
  const mailTarget = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organizer.note) ? encodeURIComponent(organizer.note) : '';
  const waHref = `https://wa.me/?text=${encodeURIComponent(share)}`;
  const mailHref = `mailto:${mailTarget}?subject=${encodeURIComponent(copy.inviteMailSubject + title)}&body=${encodeURIComponent(share)}`;
  const shareBtn: CSSProperties = {
    padding: '8px 12px',
    fontSize: 13,
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    border: '1.5px solid rgba(247, 136, 18, 0.7)',
    color: '#FFFFFF',
    background: 'transparent',
  };
  const parts = useMemo(() => link.split(/(?<=[/#])/), [link]);

  return (
    <div data-invite-card={organizer.id} style={{ marginTop: 8, background: '#071947', border: '1.5px solid #D8F028', borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: '#D8F028', flex: 1, minWidth: 0 }}>
          {copy.inviteCardTitle}
          {organizer.name}
        </div>
        <button type="button" onClick={onClose} aria-label={copy.inviteClose} className="pp-pill" style={{ padding: '3px 10px' }}>
          ✕
        </button>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ display: 'grid', gap: 6, justifyItems: 'center', maxWidth: 190 }}>
          <InviteQr value={qrLink} label={copy.inviteQrAria + organizer.name} />
          <div style={{ fontSize: 11, color: '#C9D8F5', textAlign: 'center', lineHeight: 1.4 }}>{copy.inviteQrHint}</div>
        </div>
        <div style={{ flex: 1, minWidth: 220, display: 'grid', gap: 8 }}>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#FF9B1A', border: '1px solid rgba(255, 155, 26, 0.7)', borderRadius: 999, padding: '2px 8px' }}>
              {copy.inviteTtlBadge}
            </span>
          </div>
          <div
            data-invite-link="1"
            data-invite-link-value={link}
            aria-label={copy.invitePersonalLink}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid rgba(247, 136, 18, 0.6)',
              background: '#051338',
              color: '#FFFFFF',
              fontSize: 12,
              lineHeight: 1.45,
              fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
              userSelect: 'all',
            }}
          >
            {parts.map((part, index) => (
              <Fragment key={`${part}-${index}`}>
                {index > 0 ? <wbr /> : null}
                {part}
              </Fragment>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              data-invite-whatsapp="1"
              style={{ ...shareBtn, background: 'linear-gradient(90deg, #F78812, #FF9B1A)', color: '#051338', border: '1.5px solid #FF9B1A' }}
            >
              {`💬 ${copy.inviteWhatsApp}`}
            </a>
            <a href={mailHref} data-invite-mail="1" style={shareBtn}>
              {`✉️ ${copy.inviteMail}`}
            </a>
            <button type="button" onClick={() => onCopy(link)} style={shareBtn}>
              {`📋 ${copy.inviteCopy}`}
            </button>
          </div>
          <div style={{ fontSize: 11, color: '#C9D8F5', lineHeight: 1.45 }}>{copy.inviteShareHint}</div>
        </div>
      </div>
    </div>
  );
}

export function InviteSheet({
  copy,
  title,
  onClose,
  children,
}: {
  copy: CopyBundle;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-invite-sheet="1"
      aria-label={copy.inviteOrganizer}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(2, 8, 28, 0.78)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '16px 10px',
        overflowY: 'auto',
      }}
    >
      <div onClick={(event) => event.stopPropagation()} style={{ width: '100%', maxWidth: 720 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#D8F028' }}>{`🔗 ${copy.inviteOrganizer} · ${title}`}</div>
          <button type="button" onClick={onClose} aria-label={copy.inviteClose} className="pp-pill" style={{ padding: '3px 10px' }}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CoOrganizerSection({
  copy,
  count,
  children,
}: {
  copy: CopyBundle;
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="pp-section-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        style={{ background: 'rgba(5, 19, 56, 0.86)', border: '1.5px solid rgba(247, 136, 18, 0.35)', borderRadius: 14, padding: '12px 14px', marginBottom: open ? 8 : 14 }}
      >
        <span style={{ color: '#FF9B1A' }}>
          {copy.coOrganizers} ({count})
        </span>
        <span style={{ color: '#D8F028' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open ? children : null}
    </div>
  );
}
