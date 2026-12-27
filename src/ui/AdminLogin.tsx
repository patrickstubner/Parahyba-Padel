import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';

export type LoginResult = 'ok' | 'failed' | 'limited' | 'unavailable';

interface AdminLoginProps {
  copy: CopyBundle;
  unavailable: boolean;
  onSubmit: (email: string, password: string) => Promise<LoginResult>;
  onCancel: () => void;
  /** Prefill the email field, e.g. after a successful password reset. */
  initialEmail?: string;
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {off ? (
        <>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </>
      ) : (
        <>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

/** Neutral email + password login card. */
export function AdminLogin({ copy, unavailable, onSubmit, onCancel, initialEmail = '' }: AdminLoginProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const canSubmit = !busy && email.trim().length > 0 && password.length > 0;

  function submit() {
    if (!canSubmit) {
      return;
    }
    setBusy(true);
    setError('');
    void onSubmit(email.trim(), password).then((result) => {
      setBusy(false);
      if (result === 'ok') {
        setEmail('');
        setPassword('');
        setShowPassword(false);
        return;
      }
      setError(result === 'limited' ? copy.adminLoginLimited : result === 'unavailable' ? copy.adminUnavailable : copy.adminLoginFailed);
    });
  }

  return (
    <section className="pp-card" data-admin-login="1">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="pp-section-title">{copy.adminTitle}</div>
        <p className="pp-hint">{copy.adminLead}</p>
        {unavailable ? <p className="pp-hint">{copy.adminUnavailable}</p> : null}
        <label className="pp-label" htmlFor="login-email">
          {copy.loginEmailLabel}
        </label>
        <input
          id="login-email"
          className="pp-input"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          maxLength={254}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label className="pp-label pp-login-password-label" htmlFor="login-password">
          {copy.loginPasswordLabel}
        </label>
        <div className="pp-password-field">
          <input
            id="login-password"
            className="pp-input pp-password-input"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            value={password}
            maxLength={256}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            className="pp-password-toggle"
            data-password-toggle="1"
            aria-label={showPassword ? copy.loginHidePassword : copy.loginShowPassword}
            aria-pressed={showPassword}
            aria-controls="login-password"
            onClick={() => setShowPassword((visible) => !visible)}
          >
            <EyeIcon off={showPassword} />
          </button>
        </div>
        {error ? (
          <p className="pp-hint pp-admin-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="pp-overview-actions pp-form-actions">
          <button type="submit" className="pp-btn" disabled={!canSubmit}>
            {copy.adminLogin}
          </button>
          <button
            type="button"
            className="pp-pill"
            onClick={() => {
              setShowPassword(false);
              setPassword('');
              onCancel();
            }}
          >
            {copy.overviewDeleteNo}
          </button>
        </div>
      </form>
      <p className="pp-login-invite-hint" data-login-invite-hint="1">
        {copy.loginInviteHint}
      </p>
    </section>
  );
}
