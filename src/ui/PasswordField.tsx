import { useState } from 'react';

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

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  showLabel: string;
  hideLabel: string;
  autoComplete?: string;
}

/** Password input with an inline eye button that toggles plain-text visibility. */
export function PasswordField({ id, label, value, onChange, showLabel, hideLabel, autoComplete = 'new-password' }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label className="pp-label pp-login-password-label" htmlFor={id}>
        {label}
      </label>
      <div className="pp-password-field">
        <input
          id={id}
          className="pp-input pp-password-input"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          maxLength={256}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="pp-password-toggle"
          data-password-toggle={id}
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((current) => !current)}
        >
          <EyeIcon off={visible} />
        </button>
      </div>
    </>
  );
}
