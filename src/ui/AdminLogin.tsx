import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';

interface AdminLoginProps {
  copy: CopyBundle;
  unavailable: boolean;
  onSubmit: (secret: string) => Promise<'ok' | 'failed' | 'limited' | 'unavailable'>;
  onCancel: () => void;
}

export function AdminLogin({ copy, unavailable, onSubmit, onCancel }: AdminLoginProps) {
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <section className="pp-card" data-admin-login="1">
      <div className="pp-section-title">{copy.adminTitle}</div>
      <p className="pp-hint">{copy.adminLead}</p>
      {unavailable ? <p className="pp-hint">{copy.adminUnavailable}</p> : null}
      <label className="pp-label" htmlFor="admin-secret">
        {copy.adminSecretLabel}
      </label>
      <input
        id="admin-secret"
        className="pp-input"
        type="password"
        autoComplete="current-password"
        value={secret}
        maxLength={256}
        onChange={(event) => setSecret(event.target.value)}
      />
      {error ? <p className="pp-hint pp-admin-error">{error}</p> : null}
      <div className="pp-overview-actions">
        <button
          type="button"
          className="pp-btn"
          disabled={busy || secret.trim().length < 1}
          onClick={() => {
            setBusy(true);
            setError('');
            void onSubmit(secret).then((result) => {
              setBusy(false);
              if (result === 'ok') {
                setSecret('');
                return;
              }
              setError(result === 'limited' ? copy.adminLoginLimited : result === 'unavailable' ? copy.adminUnavailable : copy.adminLoginFailed);
            });
          }}
        >
          {copy.adminLogin}
        </button>
        <button type="button" className="pp-pill" onClick={onCancel}>
          {copy.overviewDeleteNo}
        </button>
      </div>
    </section>
  );
}
