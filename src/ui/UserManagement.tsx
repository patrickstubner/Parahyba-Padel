import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  createResetLink,
  createUser,
  fetchUsers,
  setUserDisabled,
  type ManagedRole,
  type ManagedUser,
} from '../lib/usersApi.ts';

interface UserManagementProps {
  copy: CopyBundle;
  /** Email of the signed-in admin, used to mark and protect the own account. */
  currentEmail: string | null;
  onBack: () => void;
  onToast: (message: string) => void;
}

interface ShareState {
  link: string;
  name: string;
  email: string;
  purpose: 'setup' | 'reset';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function ShareBox({ copy, share, onClose, onToast }: { copy: CopyBundle; share: ShareState; onClose: () => void; onToast: (message: string) => void }) {
  const text = copy.usersShareBody.replace('{name}', share.name).replace('{link}', share.link);
  const mailTarget = EMAIL_PATTERN.test(share.email) ? encodeURIComponent(share.email) : '';
  const waHref = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const mailHref = `mailto:${mailTarget}?subject=${encodeURIComponent(copy.usersMailSubject + share.name)}&body=${encodeURIComponent(text)}`;
  const parts = useMemo(() => share.link.split(/(?<=[/#])/), [share.link]);

  function copyLink() {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(share.link).then(
        () => onToast(copy.inviteCopied),
        () => onToast(copy.inviteCopyFail),
      );
      return;
    }
    onToast(copy.inviteCopyFail);
  }

  return (
    <div data-user-share="1" style={{ marginTop: 10, background: '#071947', border: '1.5px solid #D8F028', borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: '#D8F028', flex: 1, minWidth: 0 }}>
          {(share.purpose === 'setup' ? copy.usersSetupLinkTitle : copy.usersResetLinkTitle) + share.name}
        </div>
        <button type="button" onClick={onClose} aria-label={copy.usersLinkClose} className="pp-pill" style={{ padding: '3px 10px' }}>
          ✕
        </button>
      </div>
      <div
        data-user-share-link={share.link}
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
          marginBottom: 8,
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
        <button type="button" onClick={copyLink} data-user-copy="1" style={shareBtn}>
          {`📋 ${copy.inviteCopy}`}
        </button>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          data-user-whatsapp="1"
          style={{ ...shareBtn, background: 'linear-gradient(90deg, #F78812, #FF9B1A)', color: '#051338', border: '1.5px solid #FF9B1A' }}
        >
          {`💬 ${copy.inviteWhatsApp}`}
        </a>
        <a href={mailHref} data-user-mail="1" style={shareBtn}>
          {`✉️ ${copy.inviteMail}`}
        </a>
      </div>
      <div style={{ fontSize: 11, color: '#C9D8F5', lineHeight: 1.45, marginTop: 8 }}>{copy.usersLinkExpiry}</div>
    </div>
  );
}

/** Admin-only user management: create accounts, issue one-time reset links, disable or re-enable accounts. */
export function UserManagement({ copy, currentEmail, onBack, onToast }: UserManagementProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<ManagedRole>('organizer');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState<ShareState | null>(null);

  const reload = useCallback(async () => {
    const result = await fetchUsers();
    setLoading(false);
    if (!result.ok) {
      setLoadError(copy.usersLoadFailed);
      return;
    }
    setLoadError('');
    setUsers(result.users);
  }, [copy.usersLoadFailed]);

  useEffect(() => {
    let cancelled = false;
    void fetchUsers().then((result) => {
      if (cancelled) {
        return;
      }
      setLoading(false);
      if (!result.ok) {
        setLoadError(copy.usersLoadFailed);
        return;
      }
      setLoadError('');
      setUsers(result.users);
    });
    return () => {
      cancelled = true;
    };
  }, [copy.usersLoadFailed]);

  function errorText(error: string | null, status: number): string {
    if (error === 'email_exists') return copy.usersEmailExists;
    if (error === 'cannot_disable_self') return copy.usersCannotDisableSelf;
    if (error === 'account_disabled') return copy.usersAccountDisabled;
    if (status === 400) return copy.usersInvalidInput;
    if (status === 429) return copy.adminLoginLimited;
    return copy.usersActionFailed;
  }

  function submitCreate() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    if (busy) {
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail) || cleanName.length === 0) {
      setFormError(copy.usersInvalidInput);
      return;
    }
    setBusy(true);
    setFormError('');
    void createUser({ email: cleanEmail, displayName: cleanName, role }).then((result) => {
      setBusy(false);
      if (!result.ok || !result.resetLink) {
        setFormError(errorText(result.error, result.status));
        return;
      }
      setShare({ link: result.resetLink, name: cleanName, email: cleanEmail, purpose: 'setup' });
      setEmail('');
      setName('');
      setRole('organizer');
      void reload();
    });
  }

  function requestResetLink(user: ManagedUser) {
    if (busy) {
      return;
    }
    setBusy(true);
    void createResetLink(user.id).then((result) => {
      setBusy(false);
      if (!result.ok || !result.resetLink) {
        onToast(errorText(result.error, result.status));
        return;
      }
      setShare({ link: result.resetLink, name: user.displayName, email: user.email, purpose: 'reset' });
      void reload();
    });
  }

  function toggleDisabled(user: ManagedUser) {
    if (busy) {
      return;
    }
    setBusy(true);
    const disable = user.disabledAt === null;
    void setUserDisabled(user.id, disable).then((result) => {
      setBusy(false);
      if (!result.ok) {
        onToast(errorText(result.error, result.status));
        return;
      }
      if (disable && share && share.email === user.email) {
        setShare(null);
      }
      void reload();
    });
  }

  const ownEmail = currentEmail?.trim().toLowerCase() ?? null;

  return (
    <section className="pp-card" data-user-management="1">
      <div className="pp-overview-head">
        <div className="pp-section-title pp-overview-title">{copy.usersTitle}</div>
        <button type="button" className="pp-pill" onClick={onBack}>
          {copy.usersBack}
        </button>
      </div>
      <p className="pp-hint">{copy.usersLead}</p>

      <form
        data-user-create="1"
        onSubmit={(event) => {
          event.preventDefault();
          submitCreate();
        }}
      >
        <div className="pp-label" style={{ marginTop: 10, color: '#FF9B1A' }}>
          {copy.usersAddHeading}
        </div>
        <label className="pp-label" htmlFor="user-email" style={{ display: 'block' }}>
          {copy.usersEmailLabel}
        </label>
        <input
          id="user-email"
          className="pp-input"
          type="email"
          autoComplete="off"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label className="pp-label" htmlFor="user-name" style={{ display: 'block' }}>
          {copy.usersNameLabel}
        </label>
        <input
          id="user-name"
          className="pp-input"
          type="text"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label className="pp-label" htmlFor="user-role" style={{ display: 'block' }}>
          {copy.usersRoleLabel}
        </label>
        <select id="user-role" className="pp-input" value={role} onChange={(event) => setRole(event.target.value === 'admin' ? 'admin' : 'organizer')}>
          <option value="organizer">{copy.usersRoleOrganizer}</option>
          <option value="admin">{copy.usersRoleAdmin}</option>
        </select>
        {formError ? (
          <p className="pp-hint pp-admin-error" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="pp-overview-actions pp-form-actions">
          <button type="submit" className="pp-btn" disabled={busy}>
            {copy.usersCreate}
          </button>
        </div>
      </form>

      {share ? <ShareBox copy={copy} share={share} onClose={() => setShare(null)} onToast={onToast} /> : null}

      <div className="pp-label" style={{ marginTop: 14, color: '#FF9B1A' }}>
        {copy.usersListHeading}
      </div>
      {loadError ? (
        <p className="pp-hint pp-admin-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {!loading && !loadError && users.length === 0 ? <p className="pp-hint">{copy.usersEmpty}</p> : null}
      <div style={{ display: 'grid', gap: 8 }}>
        {users.map((user) => {
          const isSelf = ownEmail !== null && user.email === ownEmail;
          const disabled = user.disabledAt !== null;
          return (
            <div
              key={user.id}
              className="pp-overview-item"
              data-user-row={user.id}
              style={{ border: '1px solid rgba(201, 216, 245, 0.25)', borderRadius: 12, padding: '10px 12px' }}
            >
              <div className="pp-overview-row">
                <div className="pp-overview-name" style={{ minWidth: 0 }}>
                  <strong>{user.displayName}</strong>
                  {isSelf ? <span className="pp-badge">{copy.usersYou}</span> : null}
                </div>
                <span className="pp-badge">{user.role === 'admin' ? copy.usersRoleAdmin : copy.usersRoleOrganizer}</span>
              </div>
              <div className="pp-muted" style={{ wordBreak: 'break-all' }}>
                {user.email}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <span className={disabled ? 'pp-badge is-recent' : 'pp-badge'} data-user-status={disabled ? 'disabled' : 'active'}>
                  {disabled ? copy.usersStatusDisabled : copy.usersStatusActive}
                </span>
                {user.hasPendingReset && !disabled ? <span className="pp-badge">{copy.usersStatusPending}</span> : null}
              </div>
              <div className="pp-overview-actions pp-form-actions">
                <button
                  type="button"
                  className="pp-pill"
                  data-user-reset={user.id}
                  disabled={busy || disabled}
                  onClick={() => requestResetLink(user)}
                >
                  {copy.usersResetLink}
                </button>
                {isSelf && !disabled ? null : (
                  <button
                    type="button"
                    className={disabled ? 'pp-pill' : 'pp-pill pp-pill-danger'}
                    data-user-status-toggle={user.id}
                    disabled={busy}
                    onClick={() => toggleDisabled(user)}
                  >
                    {disabled ? copy.usersEnable : copy.usersDisable}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
