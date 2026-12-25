import type { CopyBundle } from '../i18n.ts';
import type { OrganizerRole } from '../lib/organizerApi.ts';

export type ActivationState = 'confirm' | 'dead' | 'done' | 'unavailable';

interface InviteActivationProps {
  copy: CopyBundle;
  hostPath: string;
  state: ActivationState;
  deadReason: 'used' | 'expired' | 'revoked' | 'invalid';
  tournamentTitle: string;
  personName: string;
  role: OrganizerRole;
  onActivate: () => void;
  onCancel: () => void;
  onClose: () => void;
}

export function InviteActivation({
  copy,
  hostPath,
  state,
  deadReason,
  tournamentTitle,
  personName,
  role,
  onActivate,
  onCancel,
  onClose,
}: InviteActivationProps) {
  const dead = state === 'dead' || state === 'unavailable';
  const deadTitle =
    state === 'unavailable'
      ? copy.inviteApiUnavailable
      : deadReason === 'revoked'
        ? copy.inviteDeadRevoked
        : copy.inviteDeadUsed;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-activation="1"
      data-activation-state={state === 'unavailable' ? 'dead' : state}
      aria-label={copy.inviteConfirmTitle}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(2, 8, 28, 0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        overflowY: 'auto',
      }}
    >
      <div style={{ width: '100%', maxWidth: 440, background: '#051338', border: `1.5px solid ${dead ? '#FDA4AF' : '#D8F028'}`, borderRadius: 16, padding: '16px 16px' }}>
        <div style={{ fontSize: 11, color: '#C9D8F5', marginBottom: 6, wordBreak: 'break-all', fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }}>
          {state === 'done' ? `${hostPath}#…` : hostPath}
        </div>
        {state === 'done' ? (
          <>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#D8F028', marginBottom: 8 }}>{`✓ ${copy.inviteActivated}`}</div>
            <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>{copy.inviteActivatedBody.replace('{title}', tournamentTitle)}</div>
            <button type="button" className="pp-btn" data-activation-close="1" onClick={onClose}>
              {copy.inviteGoTournament}
            </button>
          </>
        ) : dead ? (
          <>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#FDA4AF', marginBottom: 8 }}>{deadTitle}</div>
            {state === 'unavailable' ? null : <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>{copy.inviteAskNew}</div>}
            <button type="button" className="pp-btn" data-activation-close="1" onClick={onClose}>
              {copy.inviteClose}
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#D8F028', marginBottom: 8 }}>{copy.inviteConfirmTitle}</div>
            <div style={{ display: 'grid', gap: 4, fontSize: 13, marginBottom: 10 }}>
              <div>
                <span style={{ color: '#C9D8F5' }}>{copy.inviteTournamentLabel}</span>
                <strong>{tournamentTitle}</strong>
              </div>
              <div>
                <span style={{ color: '#C9D8F5' }}>{copy.invitePersonLabel}</span>
                <strong>{personName}</strong>
              </div>
              <div>
                <span style={{ color: '#C9D8F5' }}>{copy.inviteRoleLabel}</span>
                <strong>{role === 'owner' ? copy.inviteMainRole : copy.inviteCoRole}</strong>
              </div>
            </div>
            <div
              style={{
                fontSize: 12,
                color: '#E5F0FF',
                lineHeight: 1.5,
                background: 'rgba(156, 196, 255, 0.12)',
                border: '1px solid rgba(156, 196, 255, 0.5)',
                borderRadius: 10,
                padding: '7px 10px',
                marginBottom: 12,
              }}
            >
              {copy.invitePreviewHint}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="pp-btn" data-activation-activate="1" onClick={onActivate}>
                {copy.inviteActivate}
              </button>
              <button type="button" className="pp-pill" data-activation-cancel="1" onClick={onCancel}>
                {copy.inviteWatchOnly}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
