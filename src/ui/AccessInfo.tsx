import type { CopyBundle } from '../i18n.ts';

interface AccessInfoProps {
  copy: CopyBundle;
  onClose: () => void;
}

export function AccessInfo({ copy, onClose }: AccessInfoProps) {
  return (
    <div
      role="dialog"
      data-access-info="1"
      aria-label={copy.organizerAccess}
      style={{ background: '#051338', border: '1.5px solid #D8F028', borderRadius: 14, padding: '12px 14px', marginBottom: 14 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: '#D8F028' }}>{`🔗 ${copy.organizerAccess}`}</div>
        <button type="button" onClick={onClose} aria-label={copy.inviteClose} className="pp-pill" style={{ padding: '3px 10px' }}>
          ✕
        </button>
      </div>
      <div style={{ fontSize: 13, color: '#E5F0FF', marginBottom: 10, lineHeight: 1.5 }}>{copy.organizerAccessBody}</div>
    </div>
  );
}
