import { useEffect, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { confirmPasswordReset, previewPasswordReset } from '../lib/usersApi.ts';
import { PasswordField } from './PasswordField.tsx';

export const MIN_NEW_PASSWORD_BYTES = 12;
export const MAX_NEW_PASSWORD_BYTES = 256;

interface PasswordResetViewProps {
  copy: CopyBundle;
  /** Token read from the URL fragment, or null when the fragment was malformed. */
  token: string | null;
  onDone: (email: string | null) => void;
}

type Phase = 'loading' | 'ready' | 'invalid' | 'success';

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** One-time password setup/reset form reached through a `#reset=<token>` link. */
export function PasswordResetView({ copy, token, onDone }: PasswordResetViewProps) {
  const [phase, setPhase] = useState<Phase>(token ? 'loading' : 'invalid');
  const [email, setEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<'setup' | 'reset' | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    void previewPasswordReset(token).then((preview) => {
      if (cancelled) {
        return;
      }
      if (!preview.ok) {
        setPhase('invalid');
        if (preview.status === 429) {
          setError(copy.resetLimited);
        }
        return;
      }
      setEmail(preview.email);
      setDisplayName(preview.displayName);
      setPurpose(preview.purpose);
      setPhase('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [token, copy.resetLimited]);

  function submit() {
    if (!token || busy) {
      return;
    }
    const bytes = utf8Length(password);
    if (bytes < MIN_NEW_PASSWORD_BYTES || bytes > MAX_NEW_PASSWORD_BYTES) {
      setError(copy.resetTooShort);
      return;
    }
    if (password !== confirm) {
      setError(copy.resetMismatch);
      return;
    }
    setBusy(true);
    setError('');
    void confirmPasswordReset(token, password).then((result) => {
      setBusy(false);
      setPassword('');
      setConfirm('');
      if (result.ok) {
        setPhase('success');
        return;
      }
      if (result.status === 429) {
        setError(copy.resetLimited);
        return;
      }
      if (result.error === 'invalid_password') {
        setError(copy.resetTooShort);
        return;
      }
      if (result.status === 404 || result.status === 410) {
        setPhase('invalid');
        return;
      }
      setError(copy.resetFailed);
    });
  }

  if (phase === 'loading') {
    return (
      <section className="pp-card" data-password-reset="loading">
        <div className="pp-section-title">{copy.resetTitle}</div>
      </section>
    );
  }

  if (phase === 'invalid') {
    return (
      <section className="pp-card" data-password-reset="invalid">
        <div className="pp-section-title">{copy.resetTitle}</div>
        <p className="pp-hint pp-admin-error" role="alert">
          {error || copy.resetInvalid}
        </p>
        <div className="pp-overview-actions pp-form-actions">
          <button type="button" className="pp-btn" onClick={() => onDone(null)}>
            {copy.resetToLogin}
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'success') {
    return (
      <section className="pp-card" data-password-reset="success">
        <div className="pp-section-title">{copy.resetTitle}</div>
        <p className="pp-hint" role="status">
          {copy.resetSuccess}
        </p>
        <div className="pp-overview-actions pp-form-actions">
          <button type="button" className="pp-btn" onClick={() => onDone(email)}>
            {copy.resetToLogin}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="pp-card" data-password-reset="ready">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="pp-section-title">{purpose === 'setup' ? copy.resetSetupTitle : copy.resetTitle}</div>
        <p className="pp-hint">{copy.resetLead}</p>
        {email ? (
          <p className="pp-hint" data-reset-account="1">
            {copy.resetAccountLabel}: <strong>{displayName ? `${displayName} · ${email}` : email}</strong>
          </p>
        ) : null}
        <PasswordField
          id="reset-password"
          label={copy.resetNewPassword}
          value={password}
          onChange={setPassword}
          showLabel={copy.loginShowPassword}
          hideLabel={copy.loginHidePassword}
        />
        <PasswordField
          id="reset-password-confirm"
          label={copy.resetConfirmPassword}
          value={confirm}
          onChange={setConfirm}
          showLabel={copy.loginShowPassword}
          hideLabel={copy.loginHidePassword}
        />
        {error ? (
          <p className="pp-hint pp-admin-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="pp-overview-actions pp-form-actions">
          <button type="submit" className="pp-btn" disabled={busy || password.length === 0 || confirm.length === 0}>
            {copy.resetSubmit}
          </button>
        </div>
      </form>
    </section>
  );
}
